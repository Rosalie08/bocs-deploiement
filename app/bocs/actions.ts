"use server";

import { prisma } from "../lib/prisma";
import { revalidatePath } from "next/cache";
import { STEPS, SL } from "./config";

type Besoin = { t: string; c: string };
type SDItem = { s: string; n: string };

async function ministereBySigle(sigle: string) {
  const m = await prisma.ministere.findUnique({ where: { sigle } });
  if (!m) throw new Error(`Ministère inconnu: ${sigle}`);
  return m;
}

export async function updateCadrage(
  sigle: string,
  patch: Partial<{ status: string; next: string; notes: string; besoins: Besoin[] }>
) {
  const m = await ministereBySigle(sigle);
  await prisma.etapeData.upsert({
    where: { ministereId_stepIndex: { ministereId: m.id, stepIndex: 0 } },
    update: patch,
    create: {
      ministereId: m.id,
      stepIndex: 0,
      status: patch.status ?? "todo",
      next: patch.next ?? "",
      notes: patch.notes ?? "",
      besoins: patch.besoins ?? [],
      copro: [],
    },
  });
  revalidatePath("/");
}

export async function updateStepMeta(
  sigle: string,
  stepIndex: number,
  patch: Partial<{ notes: string; next: string; copro: string[] }>
) {
  const m = await ministereBySigle(sigle);
  await prisma.etapeData.upsert({
    where: { ministereId_stepIndex: { ministereId: m.id, stepIndex } },
    update: patch,
    create: {
      ministereId: m.id,
      stepIndex,
      status: "todo",
      notes: patch.notes ?? "",
      next: patch.next ?? "",
      copro: patch.copro ?? [],
      besoins: [],
      items: {},
    },
  });
  revalidatePath("/");
}

export async function updateRubriqueItem(
  sigle: string,
  stepIndex: number,
  idx: number,
  patch: Partial<{ s: string; n: string }>
) {
  const m = await ministereBySigle(sigle);
  const existing = await prisma.etapeData.findUnique({
    where: { ministereId_stepIndex: { ministereId: m.id, stepIndex } },
  });
  const items: Record<string, SDItem> = (existing?.items as Record<string, SDItem>) ?? {};
  const current = items[String(idx)] ?? { s: "todo", n: "" };
  items[String(idx)] = { ...current, ...patch };

  await prisma.etapeData.upsert({
    where: { ministereId_stepIndex: { ministereId: m.id, stepIndex } },
    update: { items },
    create: {
      ministereId: m.id,
      stepIndex,
      status: "todo",
      notes: "",
      next: "",
      copro: [],
      besoins: [],
      items,
    },
  });
  revalidatePath("/");
}

export async function changeMinistereStep(sigle: string, direction: "next" | "prev") {
  const m = await ministereBySigle(sigle);
  const etape = direction === "next" ? Math.min(m.etape + 1, SL.length - 1) : Math.max(m.etape - 1, 0);
  await prisma.ministere.update({ where: { id: m.id }, data: { etape, status: "active" } });
  revalidatePath("/");
}

export async function ensureStepTasks(sigle: string, stepIndex: number) {
  const m = await ministereBySigle(sigle);
  const step = STEPS[stepIndex];
  if (!step || stepIndex === 0) return [];
  const created: { id: string; title: string; desc: string; min: string; step: string; ass: string; pri: string; due: string | null; status: string }[] = [];
  for (const it of step.items) {
    if (!it.task) continue;
    const exists = await prisma.tache.findFirst({ where: { ministereId: m.id, titre: it.task } });
    if (!exists) {
      const t = await prisma.tache.create({
        data: {
          titre: it.task,
          ministereId: m.id,
          etape: step.label,
          assignee: it.resp || "PATE",
          priorite: "Moyenne",
          statut: "todo",
        },
      });
      created.push({
        id: t.id,
        title: t.titre,
        desc: "",
        min: sigle,
        step: t.etape,
        ass: t.assignee || "",
        pri: t.priorite,
        due: t.echeance,
        status: t.statut,
      });
    }
  }
  if (created.length) revalidatePath("/");
  return created;
}

type TaskInput = {
  title: string;
  desc: string;
  min: string | null;
  step: string;
  ass: string | null;
  pri: string;
  due: string | null;
  status: string;
};

export async function createTask(data: TaskInput) {
  const ministere = data.min ? await prisma.ministere.findUnique({ where: { sigle: data.min } }) : null;
  const created = await prisma.tache.create({
    data: {
      titre: data.title,
      description: data.desc || null,
      ministereId: ministere?.id ?? null,
      etape: data.step,
      assignee: data.ass || null,
      priorite: data.pri,
      echeance: data.due || null,
      statut: data.status,
    },
  });
  revalidatePath("/");
  return created.id;
}

export async function updateTask(id: string, data: TaskInput) {
  const ministere = data.min ? await prisma.ministere.findUnique({ where: { sigle: data.min } }) : null;
  await prisma.tache.update({
    where: { id },
    data: {
      titre: data.title,
      description: data.desc || null,
      ministereId: ministere?.id ?? null,
      etape: data.step,
      assignee: data.ass || null,
      priorite: data.pri,
      echeance: data.due || null,
      statut: data.status,
    },
  });
  revalidatePath("/");
}

export async function updateTaskStatus(id: string, status: string) {
  await prisma.tache.update({ where: { id }, data: { statut: status } });
  revalidatePath("/");
}

export async function deleteTask(id: string) {
  await prisma.tache.delete({ where: { id } });
  revalidatePath("/");
}

export async function resetAll() {
  await prisma.tache.deleteMany({});
  await prisma.etapeData.deleteMany({});

  const defaults: Record<string, { status: string; etape: number }> = {
    MEN: { status: "pending", etape: 0 },
    MASAE: { status: "pending", etape: 0 },
    MINCOM: { status: "active", etape: 1 },
    MEP: { status: "pending", etape: 0 },
    MI: { status: "pending", etape: 0 },
  };
  for (const [sigle, d] of Object.entries(defaults)) {
    await prisma.ministere.update({ where: { sigle }, data: d }).catch(() => {});
  }

  const mincom = await prisma.ministere.findUnique({ where: { sigle: "MINCOM" } });
  if (mincom) {
    await prisma.etapeData.create({
      data: {
        ministereId: mincom.id,
        stepIndex: 0,
        status: "done",
        notes: "Réunion tenue le 08/07/2026",
        next: "Point de suivi semaine prochaine",
        copro: [],
        besoins: [
          { t: "Gestion de projet (tâches, Gantt)", c: "t" },
          { t: "Intégration des programmes CEPSE", c: "t" },
          { t: "Niveaux d'habilitation et accès", c: "m" },
          { t: "Interopérabilité des outils", c: "t" },
          { t: "Base de données interministérielle", c: "s" },
        ],
      },
    });
    await prisma.etapeData.create({
      data: {
        ministereId: mincom.id,
        stepIndex: 1,
        status: "todo",
        notes: "",
        next: "",
        copro: ["Coordo. adjoint DU", "Coordo. CEPSE", "Coordo. informatique"],
        besoins: [],
        items: {},
      },
    });
    await prisma.tache.createMany({
      data: [
        { titre: "Recevoir liste membres Co-proj", ministereId: mincom.id, etape: "Cadrage", assignee: "PATE", priorite: "Haute", statut: "doing" },
        { titre: "Valider calendrier déploiement", ministereId: mincom.id, etape: "Préparation", assignee: "PATE", priorite: "Haute", statut: "todo" },
        { titre: "Rédiger TDR atelier opérationnalisation", ministereId: mincom.id, etape: "Opérationnalisation", assignee: "PATE", priorite: "Haute", statut: "doing" },
      ],
    });
  }

  const others: [string, string, string][] = [
    ["MEN", "Planifier réunion cadrage MEN", "PATE"],
    ["MASAE", "Planifier réunion cadrage MASAE", "PCS"],
    ["MEP", "Planifier réunion cadrage MEP", "PSII"],
    ["MI", "Planifier réunion cadrage MI", "PSII"],
  ];
  for (const [sigle, titre, ass] of others) {
    const min = await prisma.ministere.findUnique({ where: { sigle } });
    if (min) {
      await prisma.tache.create({
        data: { titre, ministereId: min.id, etape: "Cadrage", assignee: ass, priorite: "Moyenne", statut: "todo" },
      });
    }
  }

  revalidatePath("/");
}
