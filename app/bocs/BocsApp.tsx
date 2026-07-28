"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SL, STEPS, MINS, PRIS, MBRS, STATUTS, sdotC, isLate, isToday, fmt } from "./config";
import type { Pil, Task, SD0, SDN, Besoin } from "./types";
import * as actions from "./actions";

type View = "pilotes" | "kanban" | "backlog" | "reporting";

type TaskFormData = {
  title: string;
  desc: string;
  min: string | null;
  step: string;
  ass: string | null;
  pri: string;
  due: string | null;
  status: string;
};

function defaultSD(stepIndex: number): SD0 | SDN {
  return stepIndex === 0
    ? { status: "todo", besoins: [], next: "", notes: "" }
    : { items: {}, notes: "", next: "", ...(stepIndex === 1 ? { copro: [] } : {}) };
}

export default function BocsApp({ initialPils, initialTasks }: { initialPils: Pil[]; initialTasks: Task[] }) {
  const [pils, setPils] = useState<Pil[]>(initialPils);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [view, setView] = useState<View>("pilotes");
  const [selM, setSelM] = useState<string>(
    initialPils.find((p) => p.status === "active")?.id ?? initialPils[0]?.id ?? ""
  );
  const [openAcc, setOpenAcc] = useState<Record<string, boolean>>({});
  const [filters, setFilters] = useState({ min: "", ass: "", pri: "" });
  const [taskModal, setTaskModal] = useState<{ open: boolean; id: string | null; prefill?: Partial<TaskFormData> }>({
    open: false,
    id: null,
  });
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const dragId = useRef<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const selPil = pils.find((p) => p.id === selM) ?? null;

  useEffect(() => {
    if (!selPil || selPil.status !== "active") return;
    actions.ensureStepTasks(selPil.id, selPil.etape).then((created) => {
      if (created && created.length) {
        setTasks((prev) => [...prev, ...(created as Task[])]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selPil?.id, selPil?.etape, selPil?.status]);

  function updatePil(sigle: string, fn: (p: Pil) => Pil) {
    setPils((prev) => prev.map((p) => (p.id === sigle ? fn(p) : p)));
  }
  function updateSD(sigle: string, stepIndex: number, fn: (sd: SD0 & SDN) => SD0 | SDN) {
    updatePil(sigle, (p) => ({
      ...p,
      sd: { ...p.sd, [stepIndex]: fn((p.sd[stepIndex] ?? defaultSD(stepIndex)) as SD0 & SDN) },
    }));
  }

  function handleCadrageField(sigle: string, field: "status" | "next" | "notes", value: string) {
    updateSD(sigle, 0, (sd) => ({ ...sd, [field]: value }));
    actions.updateCadrage(sigle, { [field]: value });
  }
  function handleBesoinsRaw(sigle: string, raw: string) {
    const besoins: Besoin[] = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [t, c] = s.split("|").map((x) => x.trim());
        return { t: t || s, c: c || "t" };
      });
    updateSD(sigle, 0, (sd) => ({ ...sd, besoins }));
    actions.updateCadrage(sigle, { besoins });
  }
  function handleStepMeta(sigle: string, stepIndex: number, field: "notes" | "next", value: string) {
    updateSD(sigle, stepIndex, (sd) => ({ ...sd, [field]: value }));
    actions.updateStepMeta(sigle, stepIndex, { [field]: value });
  }
  function handleCoProj(sigle: string, raw: string) {
    const copro = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    updateSD(sigle, 1, (sd) => ({ ...sd, copro }));
    actions.updateStepMeta(sigle, 1, { copro });
  }
  function handleRubriqueStatus(sigle: string, stepIndex: number, idx: number, status: string) {
    updateSD(sigle, stepIndex, (sd) => ({
      ...sd,
      items: { ...sd.items, [String(idx)]: { ...(sd.items?.[String(idx)] ?? { s: "todo", n: "" }), s: status } },
    }));
    actions.updateRubriqueItem(sigle, stepIndex, idx, { s: status });
  }
  function handleRubriqueNote(sigle: string, stepIndex: number, idx: number, note: string) {
    updateSD(sigle, stepIndex, (sd) => ({
      ...sd,
      items: { ...sd.items, [String(idx)]: { ...(sd.items?.[String(idx)] ?? { s: "todo", n: "" }), n: note } },
    }));
    actions.updateRubriqueItem(sigle, stepIndex, idx, { n: note });
  }
  function handleLinkedTaskStatus(taskId: string, status: string) {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
    actions.updateTaskStatus(taskId, status);
  }
  function handleAdvStep(sigle: string) {
    const p = pils.find((x) => x.id === sigle);
    if (!p) return;
    if (p.etape >= SL.length - 1) {
      alert("Dernière étape atteinte.");
      return;
    }
    if (!confirm(`Passer à l'étape : ${SL[p.etape + 1]} ?`)) return;
    updatePil(sigle, (pp) => ({ ...pp, etape: pp.etape + 1, status: "active" }));
    actions.changeMinistereStep(sigle, "next");
  }
  function handlePrevStep(sigle: string) {
    const p = pils.find((x) => x.id === sigle);
    if (!p) return;
    if (p.etape <= 0) {
      alert("Vous êtes déjà à la première étape.");
      return;
    }
    if (!confirm(`Revenir à l'étape précédente : ${SL[p.etape - 1]} ?`)) return;
    updatePil(sigle, (pp) => ({ ...pp, etape: pp.etape - 1, status: "active" }));
    actions.changeMinistereStep(sigle, "prev");
  }
  function handleCreateStepTask(sigle: string, stepIndex: number, idx: number) {
    const it = STEPS[stepIndex].items[idx];
    if (!it?.task) return;
    const data: TaskFormData = {
      title: it.task,
      desc: "",
      min: sigle,
      step: STEPS[stepIndex].label,
      ass: it.resp || "PATE",
      pri: "Moyenne",
      due: null,
      status: "todo",
    };
    actions.createTask(data).then((id) => {
      setTasks((prev) => [...prev, { id, ...data }]);
    });
  }

  function openTaskModal(id: string | null, prefill?: Partial<TaskFormData>) {
    setTaskModal({ open: true, id, prefill });
  }
  function closeTaskModal() {
    setTaskModal({ open: false, id: null });
  }
  function saveTaskModal(id: string | null, data: TaskFormData) {
    if (id) {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
      actions.updateTask(id, data);
    } else {
      const tempId = "tmp-" + Date.now();
      setTasks((prev) => [...prev, { id: tempId, ...data }]);
      actions.createTask(data).then((realId) => {
        setTasks((prev) => prev.map((t) => (t.id === tempId ? { ...t, id: realId } : t)));
      });
    }
    closeTaskModal();
  }
  function deleteTaskHandler(id: string) {
    if (!confirm("Supprimer ?")) return;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    actions.deleteTask(id);
    closeTaskModal();
  }

  function goKanban(min: string) {
    setView("kanban");
    setFilters((f) => ({ ...f, min }));
  }

  function onDrop(status: string) {
    setDragOverCol(null);
    const id = dragId.current;
    if (!id) return;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    actions.updateTaskStatus(id, status);
    dragId.current = null;
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify({ pils, tasks }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bocs-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
  }
  function handleReset() {
    if (!confirm("Réinitialiser ?")) return;
    actions.resetAll().then(() => window.location.reload());
  }

  function isAccOpen(key: string, fallback: boolean) {
    return openAcc[key] ?? fallback;
  }
  function toggleAcc(key: string, fallback: boolean) {
    setOpenAcc((prev) => ({ ...prev, [key]: !(prev[key] ?? fallback) }));
  }

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (t) => (!filters.min || t.min === filters.min) && (!filters.ass || t.ass === filters.ass) && (!filters.pri || t.pri === filters.pri)
      ),
    [tasks, filters]
  );

  const alerts = useMemo(
    () => ({
      late: tasks.filter((t) => t.status !== "done" && isLate(t.due)),
      today: tasks.filter((t) => t.status !== "done" && isToday(t.due)),
      blocked: tasks.filter((t) => t.status === "blocked"),
      doing: tasks.filter((t) => t.status === "doing"),
    }),
    [tasks]
  );
  const alertCount = alerts.late.length + alerts.today.length + alerts.blocked.length;

  function sendEmail() {
    let b = "RÉCAPITULATIF — BOCS Déploiement Module Ministériel\nDate : " + new Date().toLocaleDateString("fr-FR") + "\n\n";
    if (alerts.late.length) {
      b += "⚠ EN RETARD\n";
      alerts.late.forEach((t) => (b += "  - [" + t.min + "] " + t.title + " (" + fmt(t.due) + ")\n"));
      b += "\n";
    }
    if (alerts.today.length) {
      b += "📅 AUJOURD'HUI\n";
      alerts.today.forEach((t) => (b += "  - [" + t.min + "] " + t.title + "\n"));
      b += "\n";
    }
    if (alerts.blocked.length) {
      b += "🚫 BLOQUÉES\n";
      alerts.blocked.forEach((t) => (b += "  - [" + t.min + "] " + t.title + "\n"));
      b += "\n";
    }
    if (alerts.doing.length) {
      b += "🔄 EN COURS\n";
      alerts.doing.forEach((t) => (b += "  - [" + t.min + "] " + t.title + "\n"));
    }
    b += "\n--\nBOCS Suivi Déploiement";
    window.location.href =
      "mailto:?subject=" + encodeURIComponent("Récapitulatif BOCS — " + new Date().toLocaleDateString("fr-FR")) + "&body=" + encodeURIComponent(b);
  }

  function pbCls(i: number, m: Pil) {
    return i < m.etape ? "pb-d" : i === m.etape && m.status === "active" ? "pb-a" : "pb-p";
  }

  return (
    <div className="bocs-app">
      <div className="topbar">
        <div className="logo">
          BOCS — Déploiement
          <br />
          Module Ministériel
        </div>
        <div className="nav">
          <button className={`nb${view === "pilotes" ? " act" : ""}`} onClick={() => setView("pilotes")}>
            Vue Pilotes
          </button>
          <button className={`nb${view === "kanban" ? " act" : ""}`} onClick={() => setView("kanban")}>
            Kanban
          </button>
          <button className={`nb${view === "backlog" ? " act" : ""}`} onClick={() => setView("backlog")}>
            Backlog
          </button>
          <button className={`nb${view === "reporting" ? " act" : ""}`} onClick={() => setView("reporting")}>
            Reporting
          </button>
        </div>
        <div className="tr">
          <button className={`tbtn tbtn-${alertCount ? "r" : "y"}`} onClick={() => setAlertsOpen(true)}>
            🔔 Alertes{alertCount ? <span className="abadge">{alertCount}</span> : null}
          </button>
          <button className="tbtn" onClick={exportJSON}>
            💾 Backup
          </button>
          <button className="tbtn" onClick={handleReset}>
            Réinitialiser
          </button>
        </div>
      </div>

      {(view === "kanban" || view === "backlog") && (
        <div className="toolbar show">
          <label>Ministère</label>
          <select value={filters.min} onChange={(e) => setFilters((f) => ({ ...f, min: e.target.value }))}>
            <option value="">Tous</option>
            {MINS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <label>Assigné</label>
          <select value={filters.ass} onChange={(e) => setFilters((f) => ({ ...f, ass: e.target.value }))}>
            <option value="">Tous</option>
            {MBRS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <label>Priorité</label>
          <select value={filters.pri} onChange={(e) => setFilters((f) => ({ ...f, pri: e.target.value }))}>
            <option value="">Toutes</option>
            {PRIS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className="add-btn" onClick={() => openTaskModal(null)}>
            + Nouvelle tâche
          </button>
        </div>
      )}

      {/* VUE PILOTES */}
      <div className={`view${view === "pilotes" ? " act" : ""}`}>
        <div className="pstats">
          <div className="ps">
            <div className="ps-l">Ministères pilotes</div>
            <div className="ps-v">{pils.length}</div>
          </div>
          <div className="ps">
            <div className="ps-l">Cadrage démarré</div>
            <div className="ps-v ok">{pils.filter((p) => p.status === "active").length}</div>
          </div>
          <div className="ps">
            <div className="ps-l">Tâches réalisées</div>
            <div className="ps-v ok">
              {tasks.filter((t) => t.status === "done").length}/{tasks.length}
            </div>
          </div>
          <div className="ps">
            <div className="ps-l">Tâches en cours</div>
            <div className="ps-v">{tasks.filter((t) => t.status === "doing").length}</div>
          </div>
        </div>

        <div className="pcards">
          {pils.map((m) => (
            <div key={m.id} className={`pcard${m.id === selM ? " sel" : ""}`} onClick={() => setSelM(m.id)}>
              <div className="pc-n">{m.id}</div>
              <div className="pc-f">{m.full}</div>
              <span className={`pbdg b-${m.status === "active" ? "act" : m.status === "deprio" ? "dep" : "pen"}`}>
                {m.status === "active" ? "En cours" : m.status === "deprio" ? "Déprio." : "En attente"}
              </span>
              <div className="pbar">
                {SL.map((_, i) => (
                  <div key={i} className={`pb ${pbCls(i, m)}`} title={SL[i]} />
                ))}
              </div>
              <div className="pc-m">
                {m.status === "active"
                  ? `Étape ${m.etape + 1} · ${SL[m.etape]}`
                  : m.status === "deprio"
                  ? "Déprioritisé"
                  : "Pas encore démarré"}
              </div>
            </div>
          ))}
        </div>

        {selPil && (
          <DetailPanel
            m={selPil}
            tasks={tasks}
            isAccOpen={isAccOpen}
            toggleAcc={toggleAcc}
            onCadrageField={handleCadrageField}
            onBesoinsRaw={handleBesoinsRaw}
            onStepMeta={handleStepMeta}
            onCoProj={handleCoProj}
            onRubriqueStatus={handleRubriqueStatus}
            onRubriqueNote={handleRubriqueNote}
            onLinkedTaskStatus={handleLinkedTaskStatus}
            onCreateStepTask={handleCreateStepTask}
            onFocus={() => setFocusId(selPil.id)}
            onGoKanban={() => goKanban(selPil.id)}
            onNewTask={() => openTaskModal(null, { min: selPil.id, step: "Cadrage" })}
            onPrevStep={() => handlePrevStep(selPil.id)}
            onAdvStep={() => handleAdvStep(selPil.id)}
            onOpenTask={(id) => openTaskModal(id)}
            onOpenTaskPre={(min, step) => openTaskModal(null, { min, step })}
          />
        )}
      </div>

      {/* VUE KANBAN */}
      <div className={`view${view === "kanban" ? " act" : ""}`}>
        <div className="kanban">
          {(["todo", "doing", "blocked", "done"] as const).map((s) => {
            const label = { todo: "À faire", doing: "En cours", blocked: "Bloqué", done: "Fait" }[s];
            const col = filteredTasks.filter((t) => t.status === s);
            return (
              <div key={s}>
                <div className={`ch ch-${s}`}>
                  {label} <span className="cc">{col.length}</span>
                </div>
                <div
                  className={`cb${dragOverCol === s ? " dov" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol(s);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    onDrop(s);
                  }}
                >
                  {col.length ? (
                    col.map((t) => (
                      <div
                        key={t.id}
                        className={`ticket t-p${t.pri === "Haute" ? "h" : t.pri === "Moyenne" ? "m" : "b"}`}
                        draggable
                        onDragStart={() => {
                          dragId.current = t.id;
                        }}
                      >
                        <div className="th">
                          <div className="tt">{t.title}</div>
                          <button className="te" onClick={() => openTaskModal(t.id)}>
                            ✎
                          </button>
                        </div>
                        <div className="ttags">
                          {t.min && <span className="tag tag-min">{t.min}</span>}
                          <span className="tag tag-step">{t.step}</span>
                          <span className={`tag tag-p${t.pri === "Haute" ? "h" : t.pri === "Moyenne" ? "m" : "b"}`}>{t.pri}</span>
                        </div>
                        <div className="tf">
                          <span className="ta">👤 {t.ass || "—"}</span>
                          <span className={`td${isLate(t.due) && t.status !== "done" ? " late" : ""}`}>{fmt(t.due)}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="ec">Aucune tâche</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* VUE BACKLOG */}
      <div className={`view${view === "backlog" ? " act" : ""}`}>
        <table className="blt">
          <thead>
            <tr>
              <th>Tâche</th>
              <th>Ministère</th>
              <th>Étape</th>
              <th>Assigné</th>
              <th>Priorité</th>
              <th>Échéance</th>
              <th>Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.length ? (
              filteredTasks.map((t) => (
                <tr key={t.id}>
                  <td style={{ fontWeight: 500, maxWidth: 200 }}>{t.title}</td>
                  <td>{t.min ? <span className="tag tag-min">{t.min}</span> : "—"}</td>
                  <td>
                    <span className="tag tag-step">{t.step}</span>
                  </td>
                  <td>{t.ass || "—"}</td>
                  <td>
                    <span className={`tag tag-p${t.pri === "Haute" ? "h" : t.pri === "Moyenne" ? "m" : "b"}`}>{t.pri}</span>
                  </td>
                  <td
                    style={{
                      color: isLate(t.due) && t.status !== "done" ? "#C0392B" : "inherit",
                      fontWeight: isLate(t.due) && t.status !== "done" ? 600 : 400,
                    }}
                  >
                    {fmt(t.due)}
                  </td>
                  <td>
                    <span className={`spill sp-${t.status}`}>{STATUTS[t.status] || t.status}</span>
                  </td>
                  <td>
                    <button className="te" onClick={() => openTaskModal(t.id)} style={{ fontSize: 15, color: "#888" }}>
                      ✎
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", color: "#aaa", padding: 20 }}>
                  Aucune tâche
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* VUE REPORTING */}
      <div className={`view${view === "reporting" ? " act" : ""}`}>
        <ReportingView pils={pils} tasks={tasks} />
      </div>

      {taskModal.open && (
        <TaskModal
          id={taskModal.id}
          task={taskModal.id ? tasks.find((t) => t.id === taskModal.id) ?? null : null}
          prefill={taskModal.prefill}
          onClose={closeTaskModal}
          onSave={saveTaskModal}
          onDelete={deleteTaskHandler}
        />
      )}

      {alertsOpen && <AlertsModal alerts={alerts} onClose={() => setAlertsOpen(false)} onSendEmail={sendEmail} />}

      {focusId && <FocusModal m={pils.find((p) => p.id === focusId)!} onClose={() => setFocusId(null)} />}
    </div>
  );
}

function DetailPanel({
  m,
  tasks,
  isAccOpen,
  toggleAcc,
  onCadrageField,
  onBesoinsRaw,
  onStepMeta,
  onCoProj,
  onRubriqueStatus,
  onRubriqueNote,
  onLinkedTaskStatus,
  onCreateStepTask,
  onFocus,
  onGoKanban,
  onNewTask,
  onPrevStep,
  onAdvStep,
  onOpenTask,
  onOpenTaskPre,
}: {
  m: Pil;
  tasks: Task[];
  isAccOpen: (key: string, fallback: boolean) => boolean;
  toggleAcc: (key: string, fallback: boolean) => void;
  onCadrageField: (sigle: string, field: "status" | "next" | "notes", value: string) => void;
  onBesoinsRaw: (sigle: string, raw: string) => void;
  onStepMeta: (sigle: string, stepIndex: number, field: "notes" | "next", value: string) => void;
  onCoProj: (sigle: string, raw: string) => void;
  onRubriqueStatus: (sigle: string, stepIndex: number, idx: number, status: string) => void;
  onRubriqueNote: (sigle: string, stepIndex: number, idx: number, note: string) => void;
  onLinkedTaskStatus: (taskId: string, status: string) => void;
  onCreateStepTask: (sigle: string, stepIndex: number, idx: number) => void;
  onFocus: () => void;
  onGoKanban: () => void;
  onNewTask: () => void;
  onPrevStep: () => void;
  onAdvStep: () => void;
  onOpenTask: (id: string) => void;
  onOpenTaskPre: (min: string, step: string) => void;
}) {
  const mt = tasks.filter((t) => t.min === m.id);
  const mDone = mt.filter((t) => t.status === "done").length;
  const mDoing = mt.filter((t) => t.status === "doing").length;
  const mTodo = mt.filter((t) => t.status === "todo" || t.status === "blocked").length;

  const d0 = (m.sd[0] as SD0) ?? { status: "todo", besoins: [], next: "", notes: "" };
  const besRaw = (d0.besoins || []).map((b) => b.t + (b.c && b.c !== "t" ? " | " + b.c : "")).join("\n");

  return (
    <div className="dpanel">
      <div className="dh">
        <div className="dav">{m.id.slice(0, 2)}</div>
        <div>
          <div className="dn">
            {m.id} — {m.full}
          </div>
          <div className="ds">
            {m.status === "active"
              ? `En cours · Étape ${m.etape + 1} · ${SL[m.etape]}`
              : m.status === "deprio"
              ? "Déprioritisé"
              : "En attente"}
          </div>
        </div>
        <div className="dhbtns">
          <button className="dbtn dbtn-g" onClick={onFocus}>
            ⛶ Focus réunion
          </button>
          <button className="dbtn dbtn-b" onClick={onGoKanban}>
            📋 Tâches Kanban
          </button>
          <button className="dbtn dbtn-b" onClick={onNewTask}>
            + Nouvelle tâche
          </button>
          <button className="dbtn" style={{ background: "#fff", border: "1px solid #888", color: "#555" }} onClick={onPrevStep}>
            ← Étape précédente
          </button>
          <button className="dbtn dbtn-o" onClick={onAdvStep}>
            → Étape suivante
          </button>
        </div>
      </div>
      <div className="counters">
        <span className="cnt cnt-d">✓ {mDone} Réalisées</span>
        <span className="cnt cnt-i">⟳ {mDoing} En cours</span>
        <span className="cnt cnt-t">○ {mTodo} À faire / Bloquées</span>
      </div>

      {SL.map((lbl, i) => {
        const isDone = i < m.etape;
        const isCur = i === m.etape && m.status === "active";
        const cls = isDone ? "don" : isCur ? "cur" : "fut";
        const nCls = isDone ? "an-d" : isCur ? "an-c" : "an-f";
        const key = `${m.id}-${i}`;
        const open = isAccOpen(key, isCur);

        return (
          <div className="acc" key={key}>
            <div className={`acc-h ${cls}`} onClick={() => toggleAcc(key, isCur)}>
              <div className={`acc-num ${nCls}`}>{i + 1}</div>
              <span className="acc-lbl" style={{ color: isDone ? "#27500A" : isCur ? "#004218" : "#aaa" }}>
                {lbl}
              </span>
              {isDone ? (
                <span className="acc-tag at-d">✓ Fait</span>
              ) : isCur ? (
                <span className="acc-tag at-c">En cours</span>
              ) : (
                <span className="acc-tag at-f">À venir</span>
              )}
              <span className={`acc-arr${open ? " op" : ""}`}>▶</span>
            </div>
            <div className={`acc-body${open ? " op" : ""}`}>
              {i === 0 ? (
                <div className="cform">
                  <div className="cf">
                    <label>Statut</label>
                    <select
                      value={d0.status || "todo"}
                      onChange={(e) => onCadrageField(m.id, "status", e.target.value)}
                    >
                      {Object.entries(STATUTS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="cf">
                    <label>Prochaine action</label>
                    <input
                      placeholder="Prochaine action..."
                      defaultValue={d0.next || ""}
                      onBlur={(e) => onCadrageField(m.id, "next", e.target.value)}
                    />
                  </div>
                  <div className="cf full">
                    <label>
                      Besoins exprimés{" "}
                      <span style={{ fontWeight: 400, color: "#bbb", fontSize: 10 }}>
                        · ajouter " | must" ou " | scope" pour catégoriser
                      </span>
                    </label>
                    <textarea
                      placeholder="Un besoin par ligne..."
                      defaultValue={besRaw}
                      onBlur={(e) => onBesoinsRaw(m.id, e.target.value)}
                    />
                    <div className="btags">
                      {(d0.besoins || []).map((b, idx) => (
                        <span key={idx} className={`btag btag-${b.c || "t"}`}>
                          {b.t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="cf full">
                    <label>Notes de la réunion</label>
                    <textarea
                      placeholder="Notes..."
                      defaultValue={d0.notes || ""}
                      onBlur={(e) => onCadrageField(m.id, "notes", e.target.value)}
                    />
                  </div>
                </div>
              ) : isCur || isDone ? (
                <StepBody
                  m={m}
                  stepIndex={i}
                  isCur={isCur}
                  tasks={tasks}
                  onStepMeta={onStepMeta}
                  onCoProj={onCoProj}
                  onRubriqueStatus={onRubriqueStatus}
                  onRubriqueNote={onRubriqueNote}
                  onLinkedTaskStatus={onLinkedTaskStatus}
                  onCreateStepTask={onCreateStepTask}
                  onOpenTask={onOpenTask}
                  onOpenTaskPre={onOpenTaskPre}
                />
              ) : (
                <div className="fut-body">
                  <div style={{ fontSize: 11, color: "#aaa", fontStyle: "italic", marginBottom: 8 }}>
                    Étape à venir — aperçu :
                  </div>
                  {STEPS[i].items.map((it, idx) => (
                    <div className="fut-item" key={idx}>
                      <span className="fut-dot" />
                      <span className="fut-name">
                        {it.l ? <strong>{it.l}. </strong> : null}
                        {it.name}
                      </span>
                      <span className="fut-resp">👤 {it.resp}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StepBody({
  m,
  stepIndex,
  isCur,
  tasks,
  onStepMeta,
  onCoProj,
  onRubriqueStatus,
  onRubriqueNote,
  onLinkedTaskStatus,
  onCreateStepTask,
  onOpenTask,
  onOpenTaskPre,
}: {
  m: Pil;
  stepIndex: number;
  isCur: boolean;
  tasks: Task[];
  onStepMeta: (sigle: string, stepIndex: number, field: "notes" | "next", value: string) => void;
  onCoProj: (sigle: string, raw: string) => void;
  onRubriqueStatus: (sigle: string, stepIndex: number, idx: number, status: string) => void;
  onRubriqueNote: (sigle: string, stepIndex: number, idx: number, note: string) => void;
  onLinkedTaskStatus: (taskId: string, status: string) => void;
  onCreateStepTask: (sigle: string, stepIndex: number, idx: number) => void;
  onOpenTask: (id: string) => void;
  onOpenTaskPre: (min: string, step: string) => void;
}) {
  const st = STEPS[stepIndex];
  const d = (m.sd[stepIndex] as SDN) ?? { items: {}, notes: "", next: "" };
  const cop = d.copro || [];

  return (
    <>
      {stepIndex === 1 && (
        <div className="copro-box">
          <div className="copro-lbl">👥 Membres du Co-proj</div>
          <div className="copro-tags">
            {cop.length ? (
              cop.map((c, i) => (
                <span key={i} className="copro-tag">
                  {c}
                </span>
              ))
            ) : (
              <span style={{ fontSize: 11, color: "#aaa", fontStyle: "italic" }}>À renseigner</span>
            )}
          </div>
          {isCur && (
            <textarea
              className="copro-ta"
              placeholder="Un membre par ligne..."
              defaultValue={cop.join("\n")}
              onBlur={(e) => onCoProj(m.id, e.target.value)}
            />
          )}
        </div>
      )}

      <div className="rub-wrap">
        {st.items.map((it, idx) => {
          const iv = d.items?.[String(idx)] ?? { s: "todo", n: "" };
          const linkedTask = it.task ? tasks.find((t) => t.min === m.id && t.title === it.task) : undefined;
          const dotColor = sdotC(linkedTask ? linkedTask.status : iv.s);

          return (
            <div className="rub-row" key={idx}>
              <div className="rub-left">
                <div className="rub-dot" style={{ background: dotColor }} />
                {it.l && <span className="rub-letter">{it.l}</span>}
                <div>
                  <div className="rub-name">{it.name}</div>
                  <div className="rub-resp">👤 {it.resp}</div>
                </div>
              </div>
              <div className="rub-right">
                {it.task ? (
                  linkedTask ? (
                    <div className="task-item">
                      <span className="task-dot" style={{ background: sdotC(linkedTask.status) }} />
                      <span className="task-title">{linkedTask.title}</span>
                      {isCur ? (
                        <>
                          <select
                            className="task-sel"
                            value={linkedTask.status}
                            onChange={(e) => onLinkedTaskStatus(linkedTask.id, e.target.value)}
                          >
                            {Object.entries(STATUTS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <input
                            className="task-note-in"
                            placeholder="Note..."
                            defaultValue={iv.n || ""}
                            onBlur={(e) => onRubriqueNote(m.id, stepIndex, idx, e.target.value)}
                          />
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 10, color: "#888" }}>{STATUTS[linkedTask.status]}</span>
                          {iv.n && <span style={{ fontSize: 10, color: "#aaa" }}> — {iv.n}</span>}
                        </>
                      )}
                    </div>
                  ) : isCur ? (
                    <button className="assoc-btn" onClick={() => onCreateStepTask(m.id, stepIndex, idx)}>
                      + Créer la tâche
                    </button>
                  ) : null
                ) : isCur ? (
                  <button className="assoc-btn" onClick={() => onOpenTaskPre(m.id, SL[stepIndex])}>
                    + Créer une tâche
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="step-footer">
        <div className="sf">
          <label>Notes générales</label>
          {isCur ? (
            <textarea defaultValue={d.notes || ""} onBlur={(e) => onStepMeta(m.id, stepIndex, "notes", e.target.value)} />
          ) : (
            <div style={{ fontSize: 11, color: "#555", minHeight: 20 }}>{d.notes || "—"}</div>
          )}
        </div>
        <div className="sf">
          <label>Prochaine action</label>
          {isCur ? (
            <input defaultValue={d.next || ""} onBlur={(e) => onStepMeta(m.id, stepIndex, "next", e.target.value)} />
          ) : (
            <div style={{ fontSize: 11, color: "#555" }}>{d.next ? "→ " + d.next : "—"}</div>
          )}
        </div>
      </div>
    </>
  );
}

function ReportingView({ pils, tasks }: { pils: Pil[]; tasks: Task[] }) {
  const all = tasks;
  return (
    <>
      <div className="rstats">
        <div className="rst">
          <div className="sl">Total tâches</div>
          <div className="sv">{all.length}</div>
        </div>
        <div className="rst">
          <div className="sl">Réalisées</div>
          <div className="sv ok">{all.filter((t) => t.status === "done").length}</div>
        </div>
        <div className="rst">
          <div className="sl">En cours</div>
          <div className="sv">{all.filter((t) => t.status === "doing").length}</div>
        </div>
        <div className="rst">
          <div className="sl">En retard</div>
          <div className="sv w">{all.filter((t) => isLate(t.due) && t.status !== "done").length}</div>
        </div>
      </div>
      <div className="rgrid">
        <div className="rc">
          <div className="rc-t">Par ministère</div>
          {MINS.map((mi) => {
            const pil = pils.find((p) => p.id === mi);
            const etape = pil ? pil.etape : 0;
            const pct = Math.round((etape / SL.length) * 100);
            const label =
              pil && pil.status === "active"
                ? `Étape ${etape}/${SL.length} — ${SL[etape]}`
                : pil && pil.etape === SL.length
                ? "Terminé"
                : "En attente";
            return (
              <div key={mi}>
                <div className="rb">
                  <span className="rb-n">{mi}</span>
                  <div className="rb-w">
                    <div className="rb-f" style={{ width: pct + "%" }} />
                  </div>
                  <span className="rb-p">{pct}%</span>
                </div>
                <div style={{ fontSize: 10, color: "#888", margin: "-5px 0 7px 90px" }}>{label}</div>
              </div>
            );
          })}
        </div>
        <div className="rc">
          <div className="rc-t">Par étape</div>
          {SL.map((s) => {
            const et = all.filter((t) => t.step === s);
            const ed = et.filter((t) => t.status === "done").length;
            const pct = et.length ? Math.round((ed / et.length) * 100) : 0;
            return (
              <div className="rb" key={s}>
                <span className="rb-n" style={{ fontSize: 11, minWidth: 110 }}>
                  {s}
                </span>
                <div className="rb-w">
                  <div className="rb-f" style={{ width: pct + "%" }} />
                </div>
                <span className="rb-p">{pct}%</span>
              </div>
            );
          })}
        </div>
        <div className="rc">
          <div className="rc-t">Par priorité</div>
          {PRIS.map((p) => {
            const pt = all.filter((t) => t.pri === p);
            const pd = pt.filter((t) => t.status === "done").length;
            const pct = pt.length ? Math.round((pd / pt.length) * 100) : 0;
            const col = p === "Haute" ? "#C0392B" : p === "Moyenne" ? "#E67E22" : "#3B6D11";
            return (
              <div className="rb" key={p}>
                <span className="rb-n" style={{ color: col, fontWeight: 700 }}>
                  {p}
                </span>
                <div className="rb-w">
                  <div className="rb-f" style={{ width: pct + "%", background: col }} />
                </div>
                <span className="rb-p">{pt.length}</span>
              </div>
            );
          })}
        </div>
        <div className="rc">
          <div className="rc-t">Tâches bloquées</div>
          {(() => {
            const bl = all.filter((t) => t.status === "blocked");
            return bl.length ? (
              bl.map((t) => (
                <div key={t.id} style={{ padding: "6px 0", borderBottom: "1px solid #f0f0f0", fontSize: 12 }}>
                  <div style={{ fontWeight: 600, color: "#C0392B" }}>{t.title}</div>
                  <div style={{ color: "#888", fontSize: 11, marginTop: 1 }}>
                    {t.min || "—"} · {t.step} · {t.ass || "—"}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ color: "#aaa", fontSize: 12, fontStyle: "italic" }}>Aucune tâche bloquée</div>
            );
          })()}
        </div>
      </div>
    </>
  );
}

function TaskModal({
  id,
  task,
  prefill,
  onClose,
  onSave,
  onDelete,
}: {
  id: string | null;
  task: Task | null;
  prefill?: Partial<TaskFormData>;
  onClose: () => void;
  onSave: (id: string | null, data: TaskFormData) => void;
  onDelete: (id: string) => void;
}) {
  const base: TaskFormData = {
    title: task?.title ?? "",
    desc: task?.desc ?? "",
    min: task?.min ?? prefill?.min ?? "",
    step: task?.step ?? prefill?.step ?? SL[0],
    ass: task?.ass ?? "",
    pri: task?.pri ?? "Moyenne",
    due: task?.due ?? "",
    status: task?.status ?? "todo",
  };
  const [form, setForm] = useState<TaskFormData>(base);

  return (
    <div className="mbg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <h3>{id ? "Modifier la tâche" : "Nouvelle tâche"}</h3>
        <div className="mf">
          <label>Titre *</label>
          <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Intitulé" />
        </div>
        <div className="mf">
          <label>Description</label>
          <textarea value={form.desc} onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))} />
        </div>
        <div className="mf">
          <label>Ministère</label>
          <select value={form.min ?? ""} onChange={(e) => setForm((f) => ({ ...f, min: e.target.value || null }))}>
            <option value="">—</option>
            {MINS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="mf">
          <label>Étape</label>
          <select value={form.step} onChange={(e) => setForm((f) => ({ ...f, step: e.target.value }))}>
            {SL.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="mf">
          <label>Assigné</label>
          <select value={form.ass ?? ""} onChange={(e) => setForm((f) => ({ ...f, ass: e.target.value || null }))}>
            <option value="">—</option>
            {MBRS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="mf">
          <label>Priorité</label>
          <select value={form.pri} onChange={(e) => setForm((f) => ({ ...f, pri: e.target.value }))}>
            {PRIS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="mf">
          <label>Échéance</label>
          <input type="date" value={form.due ?? ""} onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))} />
        </div>
        <div className="mf">
          <label>Statut</label>
          <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
            {Object.entries(STATUTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="mbtns">
          {id && (
            <button className="del" onClick={() => onDelete(id)}>
              Supprimer
            </button>
          )}
          <button onClick={onClose}>Annuler</button>
          <button
            className="sav"
            onClick={() => {
              if (!form.title.trim()) {
                alert("Titre obligatoire.");
                return;
              }
              onSave(id, form);
            }}
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

function AlertsModal({
  alerts,
  onClose,
  onSendEmail,
}: {
  alerts: { late: Task[]; today: Task[]; blocked: Task[]; doing: Task[] };
  onClose: () => void;
  onSendEmail: () => void;
}) {
  const { late, today, blocked, doing } = alerts;
  const empty = !late.length && !today.length && !blocked.length && !doing.length;
  return (
    <div className="ambg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="amod">
        <div className="ahd">
          <h3>🔔 Alertes & Résumé</h3>
          <button className="acl" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="abd">
          {empty ? (
            <div style={{ textAlign: "center", padding: 24, color: "#888", fontSize: 13 }}>✅ Tout est à jour !</div>
          ) : (
            <>
              {late.length > 0 && (
                <>
                  <div className="ast" style={{ color: "#C0392B" }}>
                    ⚠ En retard ({late.length})
                  </div>
                  {late.map((t) => (
                    <div className="ai ai-l" key={t.id}>
                      <div className="ai-n">{t.title}</div>
                      <div className="ai-m">
                        {t.min || "—"} · {t.ass || "—"} · {fmt(t.due)}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {today.length > 0 && (
                <>
                  <div className="ast" style={{ color: "#E67E22" }}>
                    📅 Aujourd&apos;hui ({today.length})
                  </div>
                  {today.map((t) => (
                    <div className="ai ai-t" key={t.id}>
                      <div className="ai-n">{t.title}</div>
                      <div className="ai-m">
                        {t.min || "—"} · {t.ass || "—"}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {blocked.length > 0 && (
                <>
                  <div className="ast" style={{ color: "#922b21" }}>
                    🚫 Bloquées ({blocked.length})
                  </div>
                  {blocked.map((t) => (
                    <div className="ai ai-b" key={t.id}>
                      <div className="ai-n">{t.title}</div>
                      <div className="ai-m">
                        {t.min || "—"} · {t.ass || "—"}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {doing.length > 0 && (
                <>
                  <div className="ast" style={{ color: "#27500A" }}>
                    🔄 En cours ({doing.length})
                  </div>
                  {doing.map((t) => (
                    <div className="ai ai-d" key={t.id}>
                      <div className="ai-n">{t.title}</div>
                      <div className="ai-m">
                        {t.min || "—"} · {t.ass || "—"} · {fmt(t.due)}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
        <div className="aft">
          <button onClick={onClose} style={{ padding: "7px 14px", borderRadius: 6, border: "1px solid #ddd", fontSize: 13, cursor: "pointer", fontFamily: "inherit", background: "#fff" }}>
            Fermer
          </button>
          <button className="embtn" onClick={onSendEmail}>
            ✉ Envoyer par email
          </button>
        </div>
      </div>
    </div>
  );
}

function FocusModal({ m, onClose }: { m: Pil; onClose: () => void }) {
  const d0 = (m.sd[0] as SD0) ?? { status: "todo", besoins: [], next: "", notes: "" };
  const cop = (m.sd[1] as SDN)?.copro || [];
  return (
    <div className="fmbg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fmod">
        <div className="fch">
          <div className="fcav">{m.id.slice(0, 2)}</div>
          <div>
            <div className="fcn">{m.id}</div>
            <div className="fcs">{m.full}</div>
          </div>
          <span
            className={`pbdg b-${m.status === "active" ? "act" : "pen"}`}
            style={{ marginLeft: "auto", fontSize: 12, padding: "5px 14px" }}
          >
            {m.status === "active" ? "En cours" : "En attente"}
          </span>
        </div>
        <div className="fsteps">
          {SL.map((s, i) => (
            <span key={s} className={`fstep fs-${i < m.etape ? "d" : i === m.etape && m.status === "active" ? "a" : "f"}`}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
        <div className="fcg">
          <div>
            <div className="fct">Besoins exprimés</div>
            {(d0.besoins || []).length ? (
              d0.besoins.map((b, i) => (
                <div className="fcbi" key={i}>
                  <span className="fbd" style={{ background: b.c === "m" ? "#3B6D11" : b.c === "s" ? "#C0392B" : "#888" }} />
                  {b.t}
                </div>
              ))
            ) : (
              <div style={{ color: "#aaa", fontSize: 12, fontStyle: "italic" }}>—</div>
            )}
            {cop.length > 0 && (
              <>
                <div className="fct">Co-proj</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {cop.map((c, i) => (
                    <span className="fcc" key={i}>
                      {c}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
          <div>
            <div className="fct">Statut cadrage</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: sdotC(d0.status || "todo"), marginBottom: 12 }}>
              {STATUTS[d0.status || "todo"]}
            </div>
            <div className="fct">Prochaine action</div>
            <div className="fcnx">{d0.next || "—"}</div>
            <div className="fct">Notes</div>
            <div style={{ fontSize: 12, color: "#555", lineHeight: 1.5 }}>{d0.notes || "—"}</div>
          </div>
        </div>
        <div style={{ textAlign: "right", marginTop: 18 }}>
          <button onClick={onClose} style={{ padding: "7px 16px", borderRadius: 6, border: "1px solid #ddd", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
