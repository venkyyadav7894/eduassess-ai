"use client";
import { useEffect, useRef, useState } from "react";

export default function Page() {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [find, setFind] = useState("");
  const load = async () => setD(await (await fetch("/api/data", { cache: "no-store" })).json());
  useEffect(() => { load(); }, []);
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState("");
  async function send(action: string, body: object = {}) {
    setMsg("");
    if (action !== "answer") setBusy(action === "generate" ? "✨ AI is generating questions..." : "Please wait...");
    try {
      const r = await fetch("/api/" + action, { method: "POST", body: JSON.stringify(body) });
      const j = await r.json();
      await load();
      setMsg(j.error ?? "");
    } catch { setMsg("Something went wrong. Please try again."); }
    finally { setBusy(""); }
  }
  const loader = busy && <div className="overlay" role="status"><div><span className="spin" />{busy}</div></div>;
  const submit = (action: string, extra = {}) => (e: any) => {
    e.preventDefault();
    send(action, { ...Object.fromEntries(new FormData(e.target)), ...extra });
  };
  if (!d) return <p>Loading...</p>;
  if (!d.user) return <div className="landing"><Theme />{loader}
    <div className="stage">
      <div className="pitch">
        <div className="logo">Edu<span>Assess</span> AI</div>
        <h1>Learn smart.<br />Test fast. <span>Grow.</span></h1>
        <p>AI-generated assessments with personalised learning recommendations.</p>
        <div className="bubbles"><i>📘</i><i>🧠</i><i>📊</i><i>🎯</i></div>
      </div>
      <form onSubmit={submit("login")}><h2>Sign in to continue</h2>
        <input name="email" type="email" placeholder="Email address" required />
        <input name="password" type="password" placeholder="Password" required />
        <button>Start learning →</button><p role="status">{msg}</p></form>
    </div>
    <div className="features">
      {[["Students", "Take timed quizzes and track topic-wise progress."], ["Instructors", "Generate questions with AI, review and publish."], ["Admins", "Manage users, courses and enrollments."]].map(([t, x]) =>
        <article key={t}><em>{t}</em><p>{x}</p></article>)}
    </div>
  </div>;
  const pages = ({ ADMIN: ["Users", "Courses"], INSTRUCTOR: ["Teach", "Reports"], STUDENT: ["Learn", "Quizzes", "Progress"] } as any)[d.user.role];
  const page = pages.includes(tab) ? tab : pages[0];
  const match = (s: string) => s.toLowerCase().includes(find.toLowerCase());
  return <main><Theme />{loader}
    {msg && <div className="toast" role="alert">{msg} <button onClick={() => setMsg("")}>✕</button></div>}
    <header><div className="logo">Edu<span>Assess</span> AI</div>
      <div><b>{d.user.name}</b> <em>{d.user.role}</em> <button onClick={() => send("logout")}>Log out</button></div></header>
    <div className="banner"><h1>Hello, {d.user.name} 👋</h1><p>{d.user.role === "ADMIN" ? "Manage your institute from one place." : d.user.role === "INSTRUCTOR" ? "Create assessments and follow student progress." : "Keep learning. Every quiz makes you stronger."}</p></div>
    <Cards d={d} />
    <input placeholder="🔍 Search..." value={find} onChange={e => setFind(e.target.value)} />
    <nav>{pages.map((x: string) => <button key={x} type="button" aria-current={x === page ? "page" : undefined} onClick={() => setTab(x)}>{x}</button>)}</nav>
    <div className={"p-" + page.toLowerCase()}>
    {d.user.role === "ADMIN" && <Admin d={d} submit={submit} send={send} match={match} />}
    {d.user.role === "INSTRUCTOR" && <Instructor d={d} submit={submit} send={send} match={match} />}
    {d.user.role === "STUDENT" && <Student d={d} send={send} match={match} />}
    </div>
  </main>;
}

function Cards({ d }: any) {
  const sum = (f: (c: any) => number) => d.courses.reduce((n: number, c: any) => n + f(c), 0);
  const items = d.user.role === "ADMIN"
    ? [["Users", d.users.length], ["Courses", d.courses.length], ["Enrollments", sum(c => c.enrollments.length)]]
    : d.user.role === "INSTRUCTOR"
    ? [["Courses", d.courses.length], ["Topics", sum(c => c.topics.length)], ["Assessments", sum(c => c.assessments.length)]]
    : [["Courses", d.courses.length], ["Assessments", sum(c => c.assessments.length)], ["Recommendations", d.recommendations.length]];
  return <div className="cards">{items.map(([label, value]) => <div key={label}><b>{value}</b>{label}</div>)}</div>;
}

// Puts the file's text into the material form so the instructor can check it before saving.
async function readFile(e: any) {
  const file = e.target.files[0], form = e.target.form;
  if (!file) return;
  if (file.size > 3_000_000) return alert("File must be under 3 MB");
  const box = form.elements.namedItem("content"), title = form.elements.namedItem("title");
  if (!title.value) title.value = file.name.replace(/\.[^.]+$/, "");
  if (file.name.toLowerCase().endsWith(".txt")) { box.value = await file.text(); return; }
  box.value = "Reading PDF..."; delete form.dataset.pdf;
  const reader = new FileReader();
  reader.onload = async () => {
    const r = await fetch("/api/extract", { method: "POST", body: JSON.stringify({ data: (form.dataset.pdf = String(reader.result).split(",")[1], form.dataset.name = file.name, form.dataset.pdf) }) });
    const j = await r.json();
    box.value = j.text ?? "";
    if (j.error) alert(j.error);
  };
  reader.readAsDataURL(file);
}

function Tips({ topicId }: any) {
  const [plan, setPlan] = useState("");
  async function get() {
    setPlan("Preparing your plan...");
    const r = await fetch("/api/tips", { method: "POST", body: JSON.stringify({ topicId }) });
    const j = await r.json();
    setPlan(j.text ?? j.error);
  }
  return <div><button onClick={get}>✨ Get AI study plan</button>{plan && <p className="why">{plan}</p>}</div>;
}

function Charts({ d }: any) {
  return <>
    <section><h2>Topic performance</h2><div className="chart">
      {d.stats.map((s: any) => <div key={s.topicId}><b>{s.percent}%</b><i style={{ height: s.percent * 1.5, background: s.percent < 50 ? "var(--orange)" : "var(--blue2)" }} />{s.topic}</div>)}
    </div>{!d.stats.length && <p>No results yet.</p>}</section>
    {d.courses.map((c: any) => {
      const scores: Record<string, { name: string; got: number; max: number }> = {};
      c.assessments.forEach((a: any) => a.attempts.filter((t: any) => t.submittedAt).forEach((t: any) => {
        const s = (scores[t.studentId] ??= { name: t.student.name, got: 0, max: 0 });
        s.got += t.score; s.max += a.questions.length;
      }));
      const top = Object.values(scores).map(s => ({ name: s.name, percent: Math.round((100 * s.got) / s.max) })).sort((x, y) => y.percent - x.percent);
      return <section key={c.id}><h2>🏆 Leaderboard: {c.title}</h2>
        <table><tbody>{top.map((s, i) => <tr key={i}><td>{["🥇", "🥈", "🥉"][i] ?? i + 1}</td><td>{s.name}</td><td>{s.percent}%</td></tr>)}</tbody></table></section>;
    })}
  </>;
}

function Theme() {
  const [dark, setDark] = useState(false);
  const apply = (on: boolean) => { setDark(on); document.documentElement.dataset.theme = on ? "dark" : "light"; };
  useEffect(() => { try { apply(localStorage.getItem("theme") === "dark"); } catch {} }, []);
  return <button type="button" className="theme" aria-label="Toggle dark mode" onClick={() => {
    apply(!dark);
    try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch {}
  }}>{dark ? "☀️ Light" : "🌙 Dark"}</button>;
}

// Shows a PDF, video or note and records how long the student uses it.
function Material({ m }: any) {
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const video = m.url?.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)?.[1];
  useEffect(() => {
    if (!open) return;
    let seconds = 0, playing = !video;
    if (video) {
      const w = window as any;
      const attach = () => new w.YT.Player(frame.current!.querySelector("iframe"), { events: { onStateChange: (e: any) => (playing = e.data === 1) } });
      if (w.YT?.Player) attach();
      else {
        w.onYouTubeIframeAPIReady = attach;
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(script);
      }
    }
    const flush = () => {
      if (seconds) fetch("/api/track", { method: "POST", keepalive: true, body: JSON.stringify({ materialId: m.id, seconds }) });
      seconds = 0;
    };
    const timer = setInterval(() => {
      if (playing && !document.hidden && frame.current?.closest("details")?.open !== false && frame.current?.offsetParent !== null) seconds++;
      if (seconds >= 10) flush();
    }, 1000);
    return () => { clearInterval(timer); flush(); };
  }, [open]);
  return <div ref={frame}>
    <button type="button" onClick={() => setOpen(!open)}>{video ? "🎬" : "📄"} {m.title} {open ? "(close)" : ""}</button>
    {m.url && !video && <a href={m.url} target="_blank" rel="noreferrer"> Open link</a>}
    {open && <>
      {video && <iframe className="viewer" src={`https://www.youtube.com/embed/${video}?enablejsapi=1`} allowFullScreen />}
      {m.fileName && <><iframe className="viewer" src={"/api/file?id=" + m.id} /><a href={"/api/file?id=" + m.id} target="_blank">Open in new tab</a></>}
      {!video && !m.fileName && <p className="why">{m.content}</p>}
    </>}
  </div>;
}

const Options = ({ list }: any) => list.map((x: any) => <option key={x.id} value={x.id}>{x.name ?? x.title}</option>);
const Stats = ({ stats }: any) => <section><h2>Topic-wise performance</h2>
  {stats.map((s: any) => <div key={s.topicId}>{s.topic}: {s.percent}% <progress value={s.percent} max={100} /></div>)}
  {!stats.length && <p>No results yet.</p>}</section>;

function Admin({ d, submit, send, match }: any) {
  return <>
    <section data-page="users"><h2>Users</h2>
      <form onSubmit={submit("addUser")}><input name="name" placeholder="Name" /><input name="email" placeholder="Email" /><input name="password" type="password" placeholder="Password (8+)" />
        <select name="role"><option>STUDENT</option><option>INSTRUCTOR</option><option>ADMIN</option></select> <button>Add user</button></form>
      {d.users.filter((u: any) => match(u.name + u.email + u.role)).map((u: any) => <p key={u.id}>{u.name}, {u.email}, {u.role} <button onClick={() => confirm("Delete user?") && send("deleteUser", { id: u.id })}>Delete</button></p>)}
    </section>
    <section data-page="courses"><h2>Courses</h2>
      <form onSubmit={submit("addCourse")}><input name="title" placeholder="Title" /><input name="code" placeholder="Code" />
        <select name="instructorId"><Options list={d.users.filter((u: any) => u.role === "INSTRUCTOR")} /></select> <button>Add course</button></form>
      <form onSubmit={submit("enroll")}><select name="studentId"><Options list={d.users.filter((u: any) => u.role === "STUDENT")} /></select> <select name="courseId"><Options list={d.courses} /></select> <button>Enroll</button></form>
      {d.courses.filter((c: any) => match(c.title + c.code)).map((c: any) => <p key={c.id}>{c.code} {c.title}: {c.instructor.name}, {c.enrollments.length} students <button onClick={() => confirm("Delete course and its data?") && send("deleteCourse", { id: c.id })}>Delete</button></p>)}
    </section>
  </>;
}

function Instructor({ d, submit, send, match }: any) {
  const [picked, setPicked] = useState<string[]>([]);
  const download = (name: string, rows: any[][]) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([rows.map(r => r.map(x => `"${String(x).replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`).join(",")).join("\n")]));
    link.download = name; link.click();
  };
  const assessmentRows = () => [["Course", "Assessment", "Student", "Marks", "Total", "Result", "Minutes taken"],
    ...d.courses.flatMap((c: any) => c.assessments.flatMap((a: any) => a.attempts.filter((t: any) => t.submittedAt).map((t: any) =>
      [c.title, a.title, t.student.name, t.score, a.questions.length, t.score >= a.passingMarks ? "Pass" : "Fail",
        ((Math.min(+new Date(t.submittedAt), +new Date(t.expiresAt)) - +new Date(t.startedAt)) / 60000).toFixed(1)])))];
  const learningRows = () => {
    const map: Record<string, any> = {};
    d.activity.forEach((x: any) => {
      const course = d.courses.find((c: any) => c.id === x.material.topic.courseId)?.title;
      const s = (map[x.studentId + course] ??= { course, name: x.student.name, pdfs: 0, pdfSec: 0, videos: 0, videoSec: 0 });
      if (x.material.url) { s.videos++; s.videoSec += x.seconds; } else { s.pdfs++; s.pdfSec += x.seconds; }
    });
    return [["Course", "Student", "PDFs/notes opened", "Reading minutes", "Videos watched", "Video minutes"],
      ...Object.values(map).map((s: any) => [s.course, s.name, s.pdfs, (s.pdfSec / 60).toFixed(1), s.videos, (s.videoSec / 60).toFixed(1)])];
  };
  const table = (title: string, rows: any[][]) => <section><h2>{title}</h2><table><tbody>
    {rows.map((r, i) => <tr key={i}>{r.map((x, j) => i ? <td key={j}>{x}</td> : <th key={j}>{x}</th>)}</tr>)}</tbody></table></section>;
  return <>
    <div data-page="reports"><Charts d={d} />{table("Assessment report", assessmentRows())}<button onClick={() => download("assessment-report.csv", assessmentRows())}>Download assessment CSV</button>
    {table("Learning report", learningRows())}<button onClick={() => download("learning-report.csv", learningRows())}>Download learning CSV</button></div>
    {d.courses.map((c: any) => <section key={c.id} data-page="teach"><h2>{c.title}</h2>
      <form onSubmit={submit("addTopic", { courseId: c.id })}><input name="name" placeholder="New topic" /><button>Add topic</button></form>
      {c.topics.map((t: any) => <details key={t.id}><summary>{t.name} ({t.questions.length} questions)</summary>
        {t.materials.map((m: any) => <p key={m.id}><b>{m.title}</b> {m.fileName && <a href={"/api/file?id=" + m.id} target="_blank">📄 PDF</a>} {m.url && <a href={m.url} target="_blank" rel="noreferrer">🎬 Link</a>} <button type="button" onClick={() => confirm("Delete this material?") && send("deleteMaterial", { id: m.id })}>Delete</button></p>)}
        <button type="button" onClick={() => confirm(`Delete topic "${t.name}" with its questions and materials?`) && send("deleteTopic", { id: t.id })}>🗑️ Delete topic</button>
        <form onSubmit={(e: any) => {
          e.preventDefault();
          const form = e.target;
          send("addMaterial", { ...Object.fromEntries(new FormData(form)), topicId: t.id, fileData: form.dataset.pdf, fileName: form.dataset.name });
          form.reset(); delete form.dataset.pdf; delete form.dataset.name;
        }}><label>Upload PDF or TXT (max 3 MB)<input type="file" accept=".pdf,.txt" onChange={readFile} /></label><input name="title" placeholder="Material title" /><input name="url" placeholder="YouTube video link (optional)" /><textarea name="content" placeholder="Notes (filled from PDF; used by AI)" /><button>Add material</button></form>
        <form onSubmit={submit("generate", { topicId: t.id })}><select name="difficulty"><option>EASY</option><option>MEDIUM</option><option>HARD</option></select> <button>✨ Generate with AI</button></form>
        {t.questions.filter((q: any) => match(q.text + q.status + q.difficulty)).map((q: any) => <form key={q.id} onSubmit={(e: any) => {
          e.preventDefault();
          const f = new FormData(e.target);
          send("review", { id: q.id, text: f.get("text"), options: f.getAll("option"), correctIndex: Number(f.get("correct")), explanation: f.get("explanation"), status: e.nativeEvent.submitter.value });
        }}><hr />
          <label><input type="checkbox" disabled={q.status !== "APPROVED"} checked={picked.includes(q.id)} onChange={e => setPicked(e.target.checked ? [...picked, q.id] : picked.filter(x => x !== q.id))} /> Use in assessment ({q.status}, {q.difficulty})</label>
          <textarea name="text" defaultValue={q.text} />
          {q.options.map((o: string, i: number) => <input key={i} name="option" defaultValue={o} />)}
          <label>Correct option <select name="correct" defaultValue={q.correctIndex}>{[0, 1, 2, 3].map(i => <option key={i} value={i}>{i + 1}</option>)}</select></label>
          <textarea name="explanation" defaultValue={q.explanation ?? ""} placeholder="Explanation (students see it after results)" />
          <button value="APPROVED">Save and approve</button> <button value="REJECTED">Reject</button></form>)}
      </details>)}
      <h3>New assessment</h3>
      <form onSubmit={submit("addAssessment", { courseId: c.id, questionIds: picked.filter(id => c.topics.some((t: any) => t.questions.some((q: any) => q.id === id))) })}>
        <input name="title" placeholder="Title" /><input name="durationMinutes" type="number" placeholder="Minutes" /><input name="passingMarks" type="number" placeholder="Passing marks" /><button>Publish with ticked questions</button></form>
      {c.assessments.map((a: any) => <div key={a.id}><h4>{a.title} {a.resultsReleased ? "(released)" : <button onClick={() => send("release", { id: a.id })}>Release results</button>}</h4>
        {a.attempts.map((t: any) => <p key={t.id}>{t.student.name}: {t.submittedAt ? `${t.score}/${a.questions.length}` : "in progress"}</p>)}</div>)}
    </section>)}
  </>;
}

function Student({ d, send, match }: any) {
  return <>
    <div data-page="progress"><Stats stats={d.stats} /></div>
    <section data-page="progress"><h2>Recommendations</h2>{d.recommendations.map((r: any) => <div key={r.id}><p>{r.reason}</p><Tips topicId={r.topicId} />{r.topic.materials.map((m: any) => <Material key={m.id} m={m} />)}</div>)}
      {!d.recommendations.length && <p>No recommendations now.</p>}</section>
    {d.courses.map((c: any) => <section key={c.id}><h2>{c.title}</h2>
      <div data-page="learn">{c.topics.filter((t: any) => match(t.name)).map((t: any) => <details key={t.id}><summary>{t.name}</summary>{t.materials.map((m: any) => <Material key={m.id} m={m} />)}</details>)}</div>
      <div data-page="quizzes">{c.assessments.filter((a: any) => match(a.title)).map((a: any) => <Exam key={a.id} a={a} now={d.now} send={send} />)}</div>
    </section>)}
  </>;
}

function Exam({ a, now, send }: any) {
  const t = a.attempt;
  const open = t && !t.submitted;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!open) return;
    const end = Date.now() + (+new Date(t.expiresAt) - +new Date(now)); // server time, not device clock
    let done = false;
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !done) { done = true; send("submit", { attemptId: t.id }); }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [open, t?.id]);
  return <div><h3>{a.title} ({a.durationMinutes} min, pass {a.passingMarks}/{a.total})</h3>
    {!t && !a.released && <button onClick={() => send("start", { id: a.id })}>Start</button>}
    {open && <p><progress value={Object.keys(t.answers).length} max={a.total} /> {Object.keys(t.answers).length}/{a.total} answered</p>}
    {open && left !== null && <b className={left <= 60 ? "timer warn" : "timer"}>Time left: {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>}
    {t?.submitted && <p>{a.released ? `Score ${t.score}/${a.total}: ${t.score >= a.passingMarks ? "Pass" : "Fail"}` : "Submitted. Waiting for results."}</p>}
    {a.released && t?.submitted && (() => {
      const wrong: Record<string, number> = {};
      a.questions.forEach((q: any) => { if (t.answers[q.id] !== q.correctIndex) wrong[q.topic] = (wrong[q.topic] ?? 0) + 1; });
      const list = Object.entries(wrong);
      return <p className="why">{list.length ? "Improve: " + list.map(([k, n]) => `${k} (${n} mistake${n > 1 ? "s" : ""})`).join(", ") : "No mistakes. Great work!"}</p>;
    })()}
    {a.questions.map((q: any) => <fieldset key={q.id} disabled={!open}><legend>{q.text}</legend>
      {q.options.map((o: string, i: number) => <label key={i}><input type="radio" name={t.id + q.id} defaultChecked={t.answers[q.id] === i} onChange={() => send("answer", { attemptId: t.id, questionId: q.id, selectedIndex: i })} /> {o} {q.correctIndex === i && <b>✓ correct</b>} {a.released && t?.answers[q.id] === i && q.correctIndex !== i && <b className="wrong">✗ your answer</b>}</label>)}{q.explanation && <p className="why">💡 {q.explanation}</p>}</fieldset>)}
    {open && <button onClick={() => confirm(`You answered ${Object.keys(t.answers).length} of ${a.total}. Submit now?`) && send("submit", { attemptId: t.id })}>Submit</button>}
  </div>;
}