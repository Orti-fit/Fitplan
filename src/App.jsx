import { useEffect, useMemo, useState } from "react";

/* ===================== utils ===================== */
const LS_WIZ = "fitplan_wizard_v2";
const LS_PROG = "fitplan_program_v2";

function safeParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}
function isoDay(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function parseISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function prettyDate(date) {
  return date.toLocaleDateString("de-AT", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}
function monthTitle(date) {
  return date.toLocaleDateString("de-AT", { month: "long", year: "numeric" });
}
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}
function mondayIndex(jsDay) {
  // JS Sun=0..Sat=6 -> Mon=0..Sun=6
  return (jsDay + 6) % 7;
}
function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}
function buildMonthCells(viewDate) {
  const first = startOfMonth(viewDate);
  const last = endOfMonth(viewDate);
  const startPad = mondayIndex(first.getDay());
  const totalDays = last.getDate();

  const cells = [];
  for (let i = 0; i < startPad; i++) cells.push({ type: "pad", key: `pad-${i}` });
  for (let d = 1; d <= totalDays; d++) {
    const dt = new Date(viewDate.getFullYear(), viewDate.getMonth(), d);
    cells.push({ type: "day", date: dt, key: isoDay(dt) });
  }
  const rem = cells.length % 7;
  if (rem !== 0) {
    for (let i = 0; i < (7 - rem); i++) cells.push({ type: "pad", key: `pad-end-${i}` });
  }
  return cells;
}
function weekKeyFromDate(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const start = new Date(year, 0, 1);
  const dayDiff = Math.floor((d - start) / (24 * 3600 * 1000));
  const wk = Math.floor((dayDiff + start.getDay()) / 7) + 1;
  return `${year}-W${String(wk).padStart(2, "0")}`;
}

/* ===================== plan calc ===================== */
function calcPlan({ sex, age, weightKg, heightCm, goal, mealMode, days }) {
  const w = Number(weightKg || 0);
  const h = Number(heightCm || 0);
  const a = Number(age || 0);
  const s = sex === "female" ? -161 : 5;
  const bmr = 10 * w + 6.25 * h - 5 * a + s;
  const tdee = bmr * 1.55;

  let kcal = tdee;
  if (goal === "cut") kcal = tdee * 0.82;
  if (goal === "recomp") kcal = tdee * 0.95;
  if (goal === "bulk") kcal = tdee * 1.10;

  const calories = Math.round(kcal);
  const protein = Math.round(w * (goal === "cut" ? 2.2 : 2.0));
  const steps = goal === "bulk" ? 7000 : goal === "cut" ? 10000 : 9000;
  const waterL = Math.round((w * 0.035) * 10) / 10;

  const mealNames =
    mealMode === 5 ? ["Frühstück", "Snack 1", "Lunch", "Snack 2", "Dinner"]
    : mealMode === 4 ? ["Frühstück", "Lunch", "Snack", "Dinner"]
    : ["Lunch", "Snack", "Dinner"];

  const template =
    days === 3 ? ["Fullbody A", "Fullbody B", "Fullbody A", "Rest", "Rest", "Rest", "Rest"]
    : days === 4 ? ["Upper", "Lower", "Rest", "Upper", "Lower", "Rest", "Rest"]
    : ["Push", "Pull", "Legs", "Rest", "Upper", "Lower", "Rest"];

  const library = {
    "Fullbody A": [
      { name: "Kniebeuge / Hack Squat", sets: 3 },
      { name: "Bankdrücken / Chest Press", sets: 3 },
      { name: "Rudern", sets: 3 },
      { name: "Seitheben", sets: 3 },
      { name: "Beinbeuger", sets: 2 },
      { name: "Bizeps", sets: 2 },
      { name: "Trizeps", sets: 2 },
    ],
    "Fullbody B": [
      { name: "RDL / Kreuzheben", sets: 3 },
      { name: "Latziehen", sets: 3 },
      { name: "Schrägbank", sets: 3 },
      { name: "Rudern (Maschine)", sets: 3 },
      { name: "Waden", sets: 3 },
      { name: "Bizeps", sets: 2 },
      { name: "Trizeps", sets: 2 },
    ],
    "Upper": [
      { name: "Bankdrücken", sets: 3 },
      { name: "Rudern", sets: 3 },
      { name: "Schrägbank", sets: 3 },
      { name: "Latziehen", sets: 3 },
      { name: "Seitheben", sets: 3 },
      { name: "Bizeps", sets: 2 },
      { name: "Trizeps", sets: 2 },
    ],
    "Lower": [
      { name: "Kniebeuge / Hack Squat", sets: 3 },
      { name: "Beinpresse", sets: 3 },
      { name: "Beinbeuger", sets: 3 },
      { name: "Waden", sets: 4 },
      { name: "Bauch", sets: 2 },
    ],
    "Push": [
      { name: "Bankdrücken", sets: 3 },
      { name: "Schrägbank", sets: 3 },
      { name: "Schulterdrücken", sets: 3 },
      { name: "Seitheben", sets: 3 },
      { name: "Trizeps", sets: 3 },
    ],
    "Pull": [
      { name: "Latziehen / Klimmzug", sets: 3 },
      { name: "Rudern", sets: 3 },
      { name: "Facepulls", sets: 3 },
      { name: "Bizeps", sets: 3 },
      { name: "Unterarme", sets: 2 },
    ],
    "Legs": [
      { name: "Kniebeuge / Hack Squat", sets: 4 },
      { name: "Beinbeuger", sets: 3 },
      { name: "Beinpresse", sets: 3 },
      { name: "Waden", sets: 4 },
      { name: "Bauch", sets: 2 },
    ],
    "Upper (Light)": [
      { name: "Chest Press", sets: 3 },
      { name: "Rudern (leicht)", sets: 3 },
      { name: "Seitheben", sets: 3 },
      { name: "Bizeps", sets: 2 },
      { name: "Trizeps", sets: 2 },
    ],
    "Lower (Light)": [
      { name: "Beinpresse", sets: 3 },
      { name: "Beinbeuger", sets: 3 },
      { name: "Waden", sets: 3 },
      { name: "Bauch", sets: 2 },
    ],
  };

  return {
    nutrition: { calories, protein, steps, waterL },
    meals: { mealMode, mealNames },
    training: { template, library }
  };
}

function mealDistribution(n) {
  if (n === 3) return [0.35, 0.15, 0.50];
  if (n === 4) return [0.25, 0.35, 0.15, 0.25];
  if (n === 5) return [0.22, 0.10, 0.28, 0.10, 0.30];
  return Array.from({ length: n }).map(() => 1 / n);
}

/* ===================== program model ===================== */
function buildProgram(startISO, plan) {
  return {
    version: 2,
    startISO,
    activeISO: startISO,
    plan,

    mealsByDay: {},      // dateISO -> { slots: {slotName: [{name,kcal,protein}]} }
    workoutLogs: {},     // dateISO -> { workoutName, exercises: { exName: {sets:[{reps,weight}] } } }
    dayInputs: {},       // dateISO -> { stepsDone, waterDoneL, sleepHours }
    checkins: {},        // weekKey -> { weightKg, mood, note, dateISO }

    favorites: [
      { name: "Hähnchen + Reis", kcal: 650, protein: 45 },
      { name: "Magerquark + Beeren", kcal: 350, protein: 35 },
      { name: "Proteinshake", kcal: 220, protein: 35 },
      { name: "Eier + Brot", kcal: 520, protein: 32 },
    ],
  };
}

/* ===================== App ===================== */
export default function App() {
  const [stage, setStage] = useState("wizard"); // wizard | program
  const [tab, setTab] = useState("today"); // today|calendar|meals|training|checkin

  // wizard state
  const [step, setStep] = useState(0);
  const [sex, setSex] = useState("");
  const [age, setAge] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [goal, setGoal] = useState("");
  const [mealMode, setMealMode] = useState(4);
  const [days, setDays] = useState(4);

  const steps = useMemo(() => ([
    { key: "sex", title: "Geschlecht" },
    { key: "age", title: "Alter" },
    { key: "weight", title: "Gewicht" },
    { key: "height", title: "Größe" },
    { key: "goal", title: "Ziel" },
    { key: "meals", title: "Mahlzeiten" },
    { key: "days", title: "Trainingstage" },
    { key: "summary", title: "Summary" },
  ]), []);
  const current = steps[step];

  const plan = useMemo(() => {
    if (!sex || !age || !weightKg || !heightCm || !goal) return null;
    return calcPlan({ sex, age, weightKg, heightCm, goal, mealMode, days });
  }, [sex, age, weightKg, heightCm, goal, mealMode, days]);

  // program
  const [program, setProgram] = useState(null);

  // calendar
  const [calView, setCalView] = useState(() => new Date());
  const calCells = useMemo(() => buildMonthCells(calView), [calView]);

  const todayISO = isoDay(new Date());
  const activeISO = program?.activeISO ?? todayISO;

  /* ===== load saved ===== */
  useEffect(() => {
    const w = safeParse(localStorage.getItem(LS_WIZ), null);
    if (w) {
      setSex(w.sex ?? "");
      setAge(w.age ?? "");
      setWeightKg(w.weightKg ?? "");
      setHeightCm(w.heightCm ?? "");
      setGoal(w.goal ?? "");
      setMealMode(w.mealMode ?? 4);
      setDays(w.days ?? 4);
      setStep(typeof w.step === "number" ? w.step : 0);
    }

    const p = safeParse(localStorage.getItem(LS_PROG), null);
    if (p?.startISO && p?.plan) {
      p.mealsByDay = p.mealsByDay ?? {};
      p.workoutLogs = p.workoutLogs ?? {};
      p.dayInputs = p.dayInputs ?? {};
      p.checkins = p.checkins ?? {};
      p.favorites = p.favorites ?? [];
      p.activeISO = p.activeISO ?? todayISO;

      setProgram(p);
      setStage("program");
      setTab("today");
    }
  }, []);

  /* ===== persist ===== */
  useEffect(() => {
    localStorage.setItem(LS_WIZ, JSON.stringify({ sex, age, weightKg, heightCm, goal, mealMode, days, step }));
  }, [sex, age, weightKg, heightCm, goal, mealMode, days, step]);

  useEffect(() => {
    if (!program) return;
    localStorage.setItem(LS_PROG, JSON.stringify(program));
  }, [program]);

  /* ===== wizard nav ===== */
  function canNext() {
    if (current.key === "sex") return !!sex;
    if (current.key === "age") return !!age;
    if (current.key === "weight") return !!weightKg;
    if (current.key === "height") return !!heightCm;
    if (current.key === "goal") return !!goal;
    if (current.key === "meals") return !!mealMode;
    if (current.key === "days") return !!days;
    if (current.key === "summary") return !!plan;
    return false;
  }
  function next() { if (canNext()) setStep((s) => Math.min(s + 1, steps.length - 1)); }
  function back() { setStep((s) => Math.max(s - 1, 0)); }

  function startProgram() {
    if (!plan) return;
    const p = buildProgram(todayISO, plan);
    initDay(p, todayISO);
    setProgram(p);
    setStage("program");
    setTab("today");
  }

  function resetAll() {
    localStorage.removeItem(LS_PROG);
    setProgram(null);
    setStage("wizard");
    setTab("today");
    setStep(0);
  }

  /* ===== day init / getters ===== */
  function workoutNameForDate(dateISO, p = program) {
    const tpl = p?.plan?.training?.template ?? [];
    if (!tpl.length) return "Workout";
    const d = parseISO(dateISO);
    const idx = mondayIndex(d.getDay());
    return tpl[idx] || "Rest";
  }

  function initDay(p, dateISO) {
    // meals
    p.mealsByDay[dateISO] = p.mealsByDay[dateISO] ?? { slots: {} };
    const mealNames = p.plan?.meals?.mealNames ?? [];
    for (const m of mealNames) {
      p.mealsByDay[dateISO].slots[m] = p.mealsByDay[dateISO].slots[m] ?? [];
    }

    // inputs
    p.dayInputs[dateISO] = p.dayInputs[dateISO] ?? { stepsDone: "", waterDoneL: "", sleepHours: "" };

    // training
    const wName = workoutNameForDate(dateISO, p);
    p.workoutLogs[dateISO] = p.workoutLogs[dateISO] ?? { workoutName: wName, exercises: {} };
    if (!p.workoutLogs[dateISO].exercises || Object.keys(p.workoutLogs[dateISO].exercises).length === 0) {
      const lib = p.plan?.training?.library ?? {};
      const list = lib[wName] ?? (wName === "Rest" ? [] : [{ name: "Übung 1", sets: 3 }]);
      const exercises = {};
      for (const ex of list) {
        const setsCount = Number(ex.sets || 3);
        exercises[ex.name] = {
          name: ex.name,
          sets: Array.from({ length: setsCount }).map(() => ({ reps: "", weight: "" }))
        };
      }
      p.workoutLogs[dateISO].exercises = exercises;
    }
  }

  function setActiveISO(dateISO) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.mealsByDay = { ...p.mealsByDay };
      p.workoutLogs = { ...p.workoutLogs };
      p.dayInputs = { ...p.dayInputs };
      initDay(p, dateISO);
      p.activeISO = dateISO;
      return p;
    });
  }

  useEffect(() => {
    if (!program || stage !== "program") return;
    // ensure active day exists
    setActiveISO(program.activeISO ?? todayISO);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  /* ===== data computed (today style) ===== */
  const activeMeals = program?.mealsByDay?.[activeISO]?.slots ?? {};
  const mealNames = program?.plan?.meals?.mealNames ?? [];
  const kcalTarget = program?.plan?.nutrition?.calories ?? 0;
  const proteinTarget = program?.plan?.nutrition?.protein ?? 0;
  const stepsTarget = program?.plan?.nutrition?.steps ?? 0;
  const waterTarget = program?.plan?.nutrition?.waterL ?? 0;

  const totals = useMemo(() => {
    const all = mealNames.flatMap((m) => activeMeals[m] ?? []);
    const kcal = all.reduce((a, x) => a + (Number(x.kcal) || 0), 0);
    const protein = all.reduce((a, x) => a + (Number(x.protein) || 0), 0);
    return { kcal, protein };
  }, [mealNames, activeMeals]);

  const dayInputs = program?.dayInputs?.[activeISO] ?? { stepsDone: "", waterDoneL: "", sleepHours: "" };
  const workoutName = workoutNameForDate(activeISO);

  function pct(val, target) {
    const v = Number(val || 0);
    const t = Number(target || 0);
    if (!t) return 0;
    return clamp(Math.round((v / t) * 100), 0, 150);
  }

  /* ===== meals interactions ===== */
  const [mealTab, setMealTab] = useState("Frühstück");
  useEffect(() => {
    if (mealNames.length && !mealNames.includes(mealTab)) setMealTab(mealNames[0]);
  }, [mealNames.join("|")]); // eslint-disable-line

  const dist = mealDistribution(mealNames.length);
  const slotTargets = mealNames.map((name, i) => ({
    name,
    kcal: Math.round(kcalTarget * (dist[i] ?? 0)),
    protein: Math.round(proteinTarget * (dist[i] ?? 0)),
  }));

  const [foodName, setFoodName] = useState("");
  const [foodKcal, setFoodKcal] = useState("");
  const [foodProtein, setFoodProtein] = useState("");

  function addMeal(slot, item) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.mealsByDay = { ...p.mealsByDay };
      const day = { ...(p.mealsByDay[activeISO] ?? { slots: {} }) };
      const slots = { ...(day.slots ?? {}) };
      const arr = [...(slots[slot] ?? [])];
      arr.push({ name: item.name, kcal: Number(item.kcal || 0), protein: Number(item.protein || 0) });
      slots[slot] = arr;
      day.slots = slots;
      p.mealsByDay[activeISO] = day;
      return p;
    });
  }

  function removeMeal(slot, idx) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.mealsByDay = { ...p.mealsByDay };
      const day = { ...(p.mealsByDay[activeISO] ?? { slots: {} }) };
      const slots = { ...(day.slots ?? {}) };
      const arr = [...(slots[slot] ?? [])];
      arr.splice(idx, 1);
      slots[slot] = arr;
      day.slots = slots;
      p.mealsByDay[activeISO] = day;
      return p;
    });
  }

  function addFavorite(fav) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.favorites = [...(p.favorites ?? [])];
      p.favorites.unshift({ name: fav.name, kcal: Number(fav.kcal || 0), protein: Number(fav.protein || 0) });
      p.favorites = p.favorites.slice(0, 24);
      return p;
    });
  }

  /* ===== training interactions ===== */
  function setSetValue(exKey, setIdx, field, value) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.workoutLogs = { ...p.workoutLogs };
      const dayLog = { ...(p.workoutLogs[activeISO] ?? { workoutName, exercises: {} }) };
      const exercises = { ...(dayLog.exercises ?? {}) };
      const ex = { ...(exercises[exKey] ?? { name: exKey, sets: [] }) };
      const sets = (ex.sets ?? []).map((s) => ({ ...s }));
      sets[setIdx] = sets[setIdx] ?? { reps: "", weight: "" };
      sets[setIdx][field] = value;
      ex.sets = sets;
      exercises[exKey] = ex;
      dayLog.exercises = exercises;
      p.workoutLogs[activeISO] = dayLog;
      return p;
    });
  }

  /* ===== inputs ===== */
  function patchInputs(patch) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.dayInputs = { ...p.dayInputs };
      const cur = { ...(p.dayInputs[activeISO] ?? { stepsDone: "", waterDoneL: "", sleepHours: "" }) };
      p.dayInputs[activeISO] = { ...cur, ...patch };
      return p;
    });
  }

  /* ===== checkin ===== */
  const wk = weekKeyFromDate(parseISO(activeISO));
  const checkin = program?.checkins?.[wk] ?? { weightKg: "", mood: 3, note: "", dateISO: activeISO };
  function saveCheckin(patch) {
    setProgram((prev) => {
      if (!prev) return prev;
      const p = { ...prev };
      p.checkins = { ...p.checkins };
      p.checkins[wk] = { ...(p.checkins[wk] ?? checkin), ...patch, dateISO: activeISO };
      return p;
    });
  }

  const checkinHistory = useMemo(() => {
    const entries = Object.entries(program?.checkins ?? {})
      .map(([weekKey, v]) => ({ weekKey, weightKg: Number(v?.weightKg || 0) }))
      .filter((x) => x.weightKg > 0)
      .sort((a, b) => (a.weekKey > b.weekKey ? 1 : -1))
      .slice(-10);

    const weights = entries.map((e) => e.weightKg);
    const minW = weights.length ? Math.min(...weights) : 0;
    const maxW = weights.length ? Math.max(...weights) : 0;
    const span = maxW - minW || 1;

    return entries.map((e) => ({
      ...e,
      pct: clamp(Math.round(((e.weightKg - minW) / span) * 100), 6, 100)
    }));
  }, [program?.checkins]);

  /* ===== calendar dot ===== */
  function dayHasData(dateISO) {
    if (!program) return false;

    const slots = program.mealsByDay?.[dateISO]?.slots ?? {};
    const hasMeals = Object.values(slots).some((arr) => (arr?.length ?? 0) > 0);

    const exercises = program.workoutLogs?.[dateISO]?.exercises ?? {};
    const hasTrain = Object.values(exercises).some((ex) =>
      (ex?.sets ?? []).some((s) => (s?.reps || s?.weight))
    );

    const inp = program.dayInputs?.[dateISO];
    const hasInp = !!(inp?.stepsDone || inp?.waterDoneL || inp?.sleepHours);

    return hasMeals || hasTrain || hasInp;
  }

  /* ===================== UI ===================== */
  return (
    <div className="page">
      <div className="appbar">
        <div className="brand">
          <h1>FitPlan</h1>
          <p>dark · elegant · daily use</p>
        </div>
        <div className="pill">
          {stage === "wizard" ? `Wizard · ${step + 1}/8` : activeISO}
        </div>
      </div>

      <div className="card">
        <div className="cardHead">
          <div className="headRow">
            <div className="stepTitle">
              {stage === "wizard"
                ? current.title
                : tab === "today" ? "Heute"
                  : tab === "calendar" ? "Kalender"
                    : tab === "meals" ? "Mahlzeiten"
                      : tab === "training" ? "Training"
                        : "Check-In"}
            </div>
            {stage === "program" && (
              <button className="btn btnDanger" type="button" onClick={resetAll}>Reset</button>
            )}
          </div>

          {stage === "wizard" && (
            <div className="progressWrap">
              <div className="progress" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
            </div>
          )}
        </div>

        <div className={"cardBody " + (stage === "program" ? "cardBodyDock" : "")}>
          {/* ===================== WIZARD ===================== */}
          {stage === "wizard" && (
            <>
              <h2 className="question">
                {current.key === "sex" && "Wähle dein Geschlecht"}
                {current.key === "age" && "Wie alt bist du?"}
                {current.key === "weight" && "Wie viel wiegst du?"}
                {current.key === "height" && "Wie groß bist du?"}
                {current.key === "goal" && "Dein Ziel"}
                {current.key === "meals" && "Mahlzeiten pro Tag"}
                {current.key === "days" && "Trainingstage pro Woche"}
                {current.key === "summary" && "Summary · Start"}
              </h2>

              {current.key === "sex" && (
                <>
                  <p className="help">Wird nur für die grobe Berechnung genutzt.</p>
                  <div className="choiceGrid">
                    <button type="button" className={"choice " + (sex === "male" ? "choiceActive" : "")} onClick={() => setSex("male")}>
                      <div><div>Male</div><div className="choiceSmall">Standard Formel</div></div>
                      <div className="choiceSmall">→</div>
                    </button>
                    <button type="button" className={"choice " + (sex === "female" ? "choiceActive" : "")} onClick={() => setSex("female")}>
                      <div><div>Female</div><div className="choiceSmall">angepasst</div></div>
                      <div className="choiceSmall">→</div>
                    </button>
                  </div>
                </>
              )}

              {current.key === "age" && (
                <>
                  <p className="help">In Jahren (z.B. 28).</p>
                  <input className="control" type="number" min="10" max="90" value={age} onChange={(e) => setAge(e.target.value)} placeholder="Alter" />
                </>
              )}

              {current.key === "weight" && (
                <>
                  <p className="help">In kg (z.B. 90.5).</p>
                  <input className="control" type="number" step="0.1" min="30" max="250" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="Gewicht (kg)" />
                </>
              )}

              {current.key === "height" && (
                <>
                  <p className="help">In cm (z.B. 183).</p>
                  <input className="control" type="number" min="120" max="230" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="Größe (cm)" />
                </>
              )}

              {current.key === "goal" && (
                <>
                  <p className="help">Cut = Defizit · Recomp = leicht runter · Bulk = Überschuss.</p>
                  <div className="choiceGrid">
                    <button type="button" className={"choice " + (goal === "cut" ? "choiceActive" : "")} onClick={() => setGoal("cut")}>
                      <div><div>Cut</div><div className="choiceSmall">Defizit</div></div><div className="choiceSmall">→</div>
                    </button>
                    <button type="button" className={"choice " + (goal === "recomp" ? "choiceActive" : "")} onClick={() => setGoal("recomp")}>
                      <div><div>Recomp</div><div className="choiceSmall">leichtes Defizit</div></div><div className="choiceSmall">→</div>
                    </button>
                    <button type="button" className={"choice " + (goal === "bulk" ? "choiceActive" : "")} onClick={() => setGoal("bulk")}>
                      <div><div>Bulk</div><div className="choiceSmall">Überschuss</div></div><div className="choiceSmall">→</div>
                    </button>
                  </div>
                </>
              )}

              {current.key === "meals" && (
                <>
                  <p className="help">Wie in Yazio: Slots pro Tag, damit es “app-like” trackbar ist.</p>
                  <div className="choiceGrid">
                    {[3, 4, 5].map((m) => (
                      <button key={m} type="button" className={"choice " + (mealMode === m ? "choiceActive" : "")} onClick={() => setMealMode(m)}>
                        <div><div>{m} Mahlzeiten</div><div className="choiceSmall">Slots + Ziele</div></div>
                        <div className="choiceSmall">→</div>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {current.key === "days" && (
                <>
                  <p className="help">3–5 Tage. Du kannst später optimieren.</p>
                  <div className="choiceGrid">
                    {[3, 4, 5].map((d) => (
                      <button key={d} type="button" className={"choice " + (days === d ? "choiceActive" : "")} onClick={() => setDays(d)}>
                        <div><div>{d} Tage</div><div className="choiceSmall">{d === 3 ? "Fullbody" : d === 4 ? "Upper/Lower" : "PPL + UL"}</div></div>
                        <div className="choiceSmall">→</div>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {current.key === "summary" && (
                <>
                  {!plan ? (
                    <p className="help">Fülle alles aus – dann wird dein Plan erstellt.</p>
                  ) : (
                    <>
                      <div className="kpis">
                        <div className="kpi">
                          <div className="kpiLabel">Kalorien</div>
                          <div className="kpiValue">{plan.nutrition.calories} kcal</div>
                          <div className="kpiSub">Ziel: {goal.toUpperCase()}</div>
                        </div>
                        <div className="kpi">
                          <div className="kpiLabel">Protein</div>
                          <div className="kpiValue">{plan.nutrition.protein} g</div>
                          <div className="kpiSub">Daily Fokus</div>
                        </div>
                        <div className="kpi">
                          <div className="kpiLabel">Steps</div>
                          <div className="kpiValue">{plan.nutrition.steps}</div>
                          <div className="kpiSub">NEAT</div>
                        </div>
                        <div className="kpi">
                          <div className="kpiLabel">Wasser</div>
                          <div className="kpiValue">{plan.nutrition.waterL} L</div>
                          <div className="kpiSub">Baseline</div>
                        </div>
                      </div>

                      <div className="kpi" style={{ marginTop: 12 }}>
                        <div className="kpiLabel">Mahlzeiten</div>
                        <div className="kpiValue">{plan.meals.mealMode} / Tag</div>
                        <div className="kpiSub">{plan.meals.mealNames.join(" · ")}</div>
                      </div>

                      <div className="actions">
                        <button className="btn btnPrimary" type="button" onClick={startProgram}>
                          ✅ Programm starten
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}

              <div className="footer">
                <button className={"btn " + (step === 0 ? "btnDisabled" : "")} type="button" onClick={back} disabled={step === 0}>
                  ← Zurück
                </button>
                <button className={"btn btnPrimary " + (!canNext() ? "btnDisabled" : "")} type="button" onClick={next} disabled={!canNext()}>
                  Weiter →
                </button>
              </div>
            </>
          )}

          {/* ===================== PROGRAM ===================== */}
          {stage === "program" && program && (
            <>
              {/* TODAY */}
              {tab === "today" && (
                <>
                  <div className="dayHeader">
                    <div>
                      <h2 className="bigDate">Heute</h2>
                      <div className="smallDate">{prettyDate(parseISO(activeISO))}</div>
                    </div>
                    <div className="pill">{Math.max(0, kcalTarget - totals.kcal)} kcal offen</div>
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Tages-Übersicht</div>

                    <div className="meter">
                      <div className="meterTop">
                        <div className="meterTitle">Kalorien</div>
                        <div className="meterValue">{totals.kcal} / {kcalTarget}</div>
                      </div>
                      <div className="meterTrack"><div className="meterFill" style={{ width: `${pct(totals.kcal, kcalTarget)}%` }} /></div>
                      <div className="meterSub">{Math.max(0, kcalTarget - totals.kcal)} offen</div>
                    </div>

                    <div className="meter">
                      <div className="meterTop">
                        <div className="meterTitle">Protein</div>
                        <div className="meterValue">{totals.protein} / {proteinTarget} g</div>
                      </div>
                      <div className="meterTrack"><div className="meterFill" style={{ width: `${pct(totals.protein, proteinTarget)}%` }} /></div>
                      <div className="meterSub">{Math.max(0, proteinTarget - totals.protein)} g offen</div>
                    </div>

                    <div className="grid2" style={{ marginTop: 12 }}>
                      <div className="miniCard">
                        <div className="miniLabel">Steps</div>
                        <div className="miniValue">{dayInputs.stepsDone || "—"} / {stepsTarget}</div>
                        <div className="meterTrack" style={{ marginTop: 10 }}>
                          <div className="meterFill" style={{ width: `${pct(dayInputs.stepsDone, stepsTarget)}%` }} />
                        </div>
                      </div>

                      <div className="miniCard">
                        <div className="miniLabel">Wasser</div>
                        <div className="miniValue">{dayInputs.waterDoneL || "—"} / {waterTarget} L</div>
                        <div className="meterTrack" style={{ marginTop: 10 }}>
                          <div className="meterFill" style={{ width: `${pct(dayInputs.waterDoneL, waterTarget)}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="hr" />

                    <div className="kpiSub">
                      Training heute: <b>{workoutName}</b> · Tippe unten auf <b>Training</b> zum Loggen.
                    </div>
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Quick Inputs</div>
                    <div className="grid2">
                      <input className="control" inputMode="numeric" placeholder="Schritte" value={dayInputs.stepsDone} onChange={(e) => patchInputs({ stepsDone: e.target.value })} />
                      <input className="control" inputMode="decimal" placeholder="Wasser (L)" value={dayInputs.waterDoneL} onChange={(e) => patchInputs({ waterDoneL: e.target.value })} />
                    </div>
                    <div style={{ marginTop: 12 }}>
                      <input className="control" inputMode="decimal" placeholder="Schlaf (h)" value={dayInputs.sleepHours} onChange={(e) => patchInputs({ sleepHours: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {/* CALENDAR */}
              {tab === "calendar" && (
                <>
                  <div className="dayHeader">
                    <div>
                      <h2 className="bigDate">Kalender</h2>
                      <div className="smallDate">{monthTitle(calView)}</div>
                    </div>

                    <div className="monthNav">
                      <button className="btn" type="button" onClick={() => setCalView((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}>←</button>
                      <button className="btn btnGhost" type="button" onClick={() => setCalView(new Date())}>Heute</button>
                      <button className="btn" type="button" onClick={() => setCalView((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}>→</button>
                    </div>
                  </div>

                  <div className="calendarWeekdays">
                    {["Mo","Di","Mi","Do","Fr","Sa","So"].map((w) => <div key={w} className="calW">{w}</div>)}
                  </div>

                  <div className="calendarGrid">
                    {calCells.map((c) => {
                      if (c.type === "pad") return <div key={c.key} className="calPad" />;
                      const dISO = isoDay(c.date);
                      const isToday = dISO === todayISO;
                      const isActive = dISO === activeISO;
                      const has = dayHasData(dISO);
                      return (
                        <button
                          key={c.key}
                          type="button"
                          className={"calDay " + (isActive ? "calDayActive " : "") + (isToday ? "calDayToday " : "")}
                          onClick={() => setActiveISO(dISO)}
                        >
                          <div className="calNum">{c.date.getDate()}</div>
                          <div className={"calDot " + (has ? "calDotOn" : "")} />
                        </button>
                      );
                    })}
                  </div>

                  <div className="hr" />

                  <div className="kpi">
                    <div className="kpiLabel">Ausgewählt</div>
                    <div className="kpiValue">{prettyDate(parseISO(activeISO))}</div>
                    <div className="kpiSub">Meals + Training + Inputs werden pro Tag gespeichert.</div>
                  </div>
                </>
              )}

              {/* MEALS */}
              {tab === "meals" && (
                <>
                  <div className="dayHeader">
                    <div>
                      <h2 className="bigDate">Mahlzeiten</h2>
                      <div className="smallDate">{prettyDate(parseISO(activeISO))}</div>
                    </div>
                    <div className="pill">{Math.max(0, kcalTarget - totals.kcal)} offen</div>
                  </div>

                  <div className="kpis">
                    <div className="kpi">
                      <div className="kpiLabel">Kalorien</div>
                      <div className="kpiValue">{totals.kcal} / {kcalTarget}</div>
                      <div className="kpiSub">{Math.max(0, kcalTarget - totals.kcal)} offen</div>
                    </div>
                    <div className="kpi">
                      <div className="kpiLabel">Protein</div>
                      <div className="kpiValue">{totals.protein} / {proteinTarget} g</div>
                      <div className="kpiSub">{Math.max(0, proteinTarget - totals.protein)} g offen</div>
                    </div>
                  </div>

                  <div className="hr" />

                  <div className="tabs">
                    {mealNames.map((m) => (
                      <button key={m} type="button" className={"tab " + (mealTab === m ? "tabActive" : "")} onClick={() => setMealTab(m)}>
                        {m}
                      </button>
                    ))}
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">{mealTab} · Ziel</div>
                    {(() => {
                      const tgt = slotTargets.find((x) => x.name === mealTab) ?? { kcal: 0, protein: 0 };
                      const doneArr = activeMeals[mealTab] ?? [];
                      const doneK = doneArr.reduce((a, x) => a + (Number(x.kcal) || 0), 0);
                      const doneP = doneArr.reduce((a, x) => a + (Number(x.protein) || 0), 0);
                      return (
                        <>
                          <div className="slotRow">
                            <div className="slotStat">
                              <div className="kpiSub">Kcal</div>
                              <div className="slotValue">{doneK} / {tgt.kcal}</div>
                            </div>
                            <div className="slotStat">
                              <div className="kpiSub">Protein</div>
                              <div className="slotValue">{doneP} / {tgt.protein} g</div>
                            </div>
                            <div className="slotStat">
                              <div className="kpiSub">Items</div>
                              <div className="slotValue">{doneArr.length}</div>
                            </div>
                          </div>

                          <div className="meter" style={{ marginTop: 12 }}>
                            <div className="meterTop">
                              <div className="meterTitle">Slot Progress</div>
                              <div className="meterValue">{doneK} / {tgt.kcal}</div>
                            </div>
                            <div className="meterTrack"><div className="meterFill" style={{ width: `${pct(doneK, tgt.kcal)}%` }} /></div>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Quick Add (Favoriten)</div>
                    <div className="favGrid">
                      {(program.favorites ?? []).slice(0, 8).map((f, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="favBtn"
                          onClick={() => addMeal(mealTab, f)}
                        >
                          <div className="favName">{f.name}</div>
                          <div className="favSub">{f.kcal} kcal · {f.protein} g</div>
                        </button>
                      ))}
                    </div>
                    <div className="kpiSub" style={{ marginTop: 10 }}>
                      Tipp: Du kannst Einträge unten speichern (als Favorit) und dann 1-Tap hinzufügen.
                    </div>
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Eintrag hinzufügen</div>
                    <div className="grid2">
                      <input className="control" placeholder="Name (z.B. Haferflocken)" value={foodName} onChange={(e) => setFoodName(e.target.value)} />
                      <input className="control" inputMode="numeric" placeholder="kcal" value={foodKcal} onChange={(e) => setFoodKcal(e.target.value)} />
                    </div>
                    <div style={{ marginTop: 12 }}>
                      <input className="control" inputMode="numeric" placeholder="Protein (g)" value={foodProtein} onChange={(e) => setFoodProtein(e.target.value)} />
                    </div>

                    <div className="actions">
                      <button
                        className="btn btnPrimary"
                        type="button"
                        onClick={() => {
                          const item = {
                            name: (foodName || "Food").trim(),
                            kcal: Number(foodKcal || 0),
                            protein: Number(foodProtein || 0),
                          };
                          addMeal(mealTab, item);
                          setFoodName(""); setFoodKcal(""); setFoodProtein("");
                        }}
                      >
                        + hinzufügen
                      </button>

                      <button
                        className="btn btnGhost"
                        type="button"
                        onClick={() => {
                          const fav = {
                            name: (foodName || "Food").trim(),
                            kcal: Number(foodKcal || 0),
                            protein: Number(foodProtein || 0),
                          };
                          addFavorite(fav);
                        }}
                      >
                        ☆ als Favorit
                      </button>
                    </div>
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">{mealTab} · Einträge</div>
                    {(activeMeals[mealTab] ?? []).length === 0 ? (
                      <div className="kpiSub">Noch keine Einträge.</div>
                    ) : (
                      <div className="mealList">
                        {(activeMeals[mealTab] ?? []).map((x, idx) => (
                          <div className="mealRow" key={idx}>
                            <div className="mealLeft">
                              <div className="mealName">{x.name}</div>
                              <div className="mealSub">{Number(x.kcal) || 0} kcal · {Number(x.protein) || 0} g Protein</div>
                            </div>
                            <button className="btn btnDanger" type="button" style={{ minWidth: 92 }} onClick={() => removeMeal(mealTab, idx)}>
                              Löschen
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TRAINING */}
              {tab === "training" && (
                <>
                  <div className="dayHeader">
                    <div>
                      <h2 className="bigDate">Training</h2>
                      <div className="smallDate">{prettyDate(parseISO(activeISO))} · {workoutName}</div>
                    </div>
                    <div className="pill">Log</div>
                  </div>

                  {workoutName === "Rest" ? (
                    <div className="kpi">
                      <div className="kpiLabel">Rest Day</div>
                      <div className="kpiSub">Heute kein geplantes Training. Du kannst trotzdem Steps/Meals tracken.</div>
                    </div>
                  ) : (
                    <div className="workoutList">
                      {Object.keys(program.workoutLogs?.[activeISO]?.exercises ?? {}).map((exKey) => {
                        const ex = program.workoutLogs[activeISO].exercises[exKey];
                        return (
                          <div className="kpi" key={exKey}>
                            <div className="kpiLabel">{ex.name}</div>

                            <div className="setGrid">
                              <div className="setRow setRowHead">
                                <div className="setIdx">Satz</div>
                                <div className="setHead">Reps</div>
                                <div className="setHead">kg</div>
                              </div>

                              {(ex.sets ?? []).map((s, i) => (
                                <div className="setRow" key={i}>
                                  <div className="setIdx">{i + 1}</div>
                                  <input
                                    className="control setInput"
                                    inputMode="numeric"
                                    placeholder="8"
                                    value={s.reps}
                                    onChange={(e) => setSetValue(exKey, i, "reps", e.target.value)}
                                  />
                                  <input
                                    className="control setInput"
                                    inputMode="decimal"
                                    placeholder="60"
                                    value={s.weight}
                                    onChange={(e) => setSetValue(exKey, i, "weight", e.target.value)}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* CHECKIN */}
              {tab === "checkin" && (
                <>
                  <div className="dayHeader">
                    <div>
                      <h2 className="bigDate">Check-In</h2>
                      <div className="smallDate">Woche {wk}</div>
                    </div>
                    <div className="pill">Weekly</div>
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Gewicht (kg)</div>
                    <input
                      className="control"
                      type="number"
                      step="0.1"
                      placeholder="z.B. 90.2"
                      value={checkin.weightKg}
                      onChange={(e) => saveCheckin({ weightKg: e.target.value })}
                    />

                    <div className="hr" />

                    <div className="kpiLabel">Feeling (1–5)</div>
                    <div className="moodRow">
                      {[1,2,3,4,5].map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={"moodBtn " + (Number(checkin.mood) === m ? "moodBtnActive" : "")}
                          onClick={() => saveCheckin({ mood: m })}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div className="hr" />

                    <div className="kpiLabel">Notiz</div>
                    <textarea
                      className="control"
                      style={{ minHeight: 110, resize: "vertical" }}
                      placeholder="Schlaf, Hunger, Stress, Energie..."
                      value={checkin.note}
                      onChange={(e) => saveCheckin({ note: e.target.value })}
                    />
                  </div>

                  <div className="kpi">
                    <div className="kpiLabel">Gewicht – Verlauf</div>
                    {checkinHistory.length === 0 ? (
                      <div className="kpiSub">Noch keine Check-Ins.</div>
                    ) : (
                      <div className="graph">
                        {checkinHistory.map((h) => (
                          <div className="barRow" key={h.weekKey}>
                            <div className="barLabel">{h.weekKey}</div>
                            <div className="barTrack">
                              <div className="barFill" style={{ width: `${h.pct}%` }} />
                            </div>
                            <div className="barValue">{h.weightKg.toFixed(1)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* bottom nav (fixed like app) */}
              <div className="dockFixed">
                <div className="dockInner">
                  <button className={"dockBtn " + (tab === "today" ? "dockBtnActive" : "")} onClick={() => setTab("today")} type="button">Heute</button>
                  <button className={"dockBtn " + (tab === "calendar" ? "dockBtnActive" : "")} onClick={() => setTab("calendar")} type="button">Kalender</button>
                  <button className={"dockBtn " + (tab === "meals" ? "dockBtnActive" : "")} onClick={() => setTab("meals")} type="button">Meals</button>
                  <button className={"dockBtn " + (tab === "training" ? "dockBtnActive" : "")} onClick={() => setTab("training")} type="button">Training</button>
                  <button className={"dockBtn " + (tab === "checkin" ? "dockBtnActive" : "")} onClick={() => setTab("checkin")} type="button">Check-In</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
