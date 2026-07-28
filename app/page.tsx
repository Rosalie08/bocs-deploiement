import { prisma } from "./lib/prisma";
import BocsApp from "./bocs/BocsApp";
import type { Pil, Task, SD0, SDN, Besoin, SDItem } from "./bocs/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const ministeres = await prisma.ministere.findMany({
    orderBy: { sigle: "asc" },
    include: { etapeData: true, taches: true },
  });

  const pils: Pil[] = ministeres.map((m) => {
    const sd: Record<number, SD0 | SDN> = {};
    for (let i = 0; i < 7; i++) {
      const row = m.etapeData.find((e) => e.stepIndex === i);
      if (i === 0) {
        sd[0] = {
          status: row?.status ?? "todo",
          besoins: (row?.besoins as Besoin[]) ?? [],
          next: row?.next ?? "",
          notes: row?.notes ?? "",
        };
      } else {
        sd[i] = {
          ...(i === 1 ? { copro: row?.copro ?? [] } : {}),
          items: (row?.items as Record<string, SDItem>) ?? {},
          notes: row?.notes ?? "",
          next: row?.next ?? "",
        };
      }
    }
    return {
      id: m.sigle,
      full: m.nom,
      status: m.status,
      etape: m.etape,
      sd,
    };
  });

  const tasks: Task[] = ministeres.flatMap((m) =>
    m.taches.map((t) => ({
      id: t.id,
      title: t.titre,
      desc: t.description ?? "",
      min: m.sigle,
      step: t.etape,
      ass: t.assignee,
      pri: t.priorite,
      due: t.echeance,
      status: t.statut,
    }))
  );

  const unlinked = await prisma.tache.findMany({ where: { ministereId: null } });
  tasks.push(
    ...unlinked.map((t) => ({
      id: t.id,
      title: t.titre,
      desc: t.description ?? "",
      min: null,
      step: t.etape,
      ass: t.assignee,
      pri: t.priorite,
      due: t.echeance,
      status: t.statut,
    }))
  );

  return <BocsApp initialPils={pils} initialTasks={tasks} />;
}
