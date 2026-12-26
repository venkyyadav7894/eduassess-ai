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
    if (action !== "answer") setBusy(action === "generate" ? "AI is generating questions..." : "Please wait...");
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
        
      </div>
      <form onSubmit={submit("login")}><h2>Sign in to continue</h2>
        <input name="email" type="email" placeholder="Email address" required />
        <input name="password" type="password" placeholder="Password" required />
        <button>Sign in →</button><p role="status">{msg}</p></form>
    </div>
    <div className="features">
      {[["Students", "Take timed quizzes and track topic-wise progress."], ["Instructors", "Generate questions with AI, review and publish."], ["Admins", "Manage users, courses and enrollments."]].map(([t, x]) =>
        <article key={t}><em>{t}</em><p>{x}</p></article>)}
    </div>
  </div>;
  const pages = ({ ADMIN: ["Users", "Courses"], INSTRUCTOR: ["Teach", "Topics", "Assessments", "Reports"], STUDENT: ["Home", "Learn", "Quizzes", "Progress"] } as any)[d.user.role];
  const page = pages.includes(tab) ? tab : pages[0];
  const match = (s: string) => s.toLowerCase().includes(find.toLowerCase());
  return <main><Theme />{loader}
    {msg && <div className="toast" role="alert">{msg} <button onClick={() => setMsg("")}>✕</button></div>}
    <header><div className="logo">Edu<span>Assess</span> AI</div>
      <div><b>{d.user.name}</b> <em>{d.user.role}</em> <button onClick={() => send("logout")}>Log out</button></div></header>
    <div className="banner"><h1>Hello, {d.user.name}</h1><p>{d.user.role === "ADMIN" ? "Manage your institute from one place." : d.user.role === "INSTRUCTOR" ? "Create assessments and follow student progress." : "Keep learning. Every quiz makes you stronger."}</p></div>
    {d.user.role !== "STUDENT" && <Cards d={d} go={(to: string, target: string) => {
      setTab(to);
      setTimeout(() => document.querySelector(target)?.scrollIntoView({ behavior: "smooth" }), 50);
    }} />}
    <input placeholder="Search..." value={find} onChange={e => setFind(e.target.value)} />
    <nav>{pages.map((x: string) => <button key={x} type="button" aria-current={x === page ? "page" : undefined} onClick={() => setTab(x)}>{x}</button>)}</nav>
    <div className={"p-" + page.toLowerCase()}>
    {d.user.role === "ADMIN" && <Admin d={d} submit={submit} send={send} match={match} />}
    {d.user.role === "INSTRUCTOR" && <Instructor d={d} submit={submit} send={send} match={match} go={(x: string) => { setTab(x); window.scrollTo(0, 0); }} />}
    {d.user.role === "STUDENT" && <Student d={d} send={send} match={match} go={(x: string) => { setTab(x); window.scrollTo(0, 0); }} />}
    </div>
  </main>;
}

function Cards({ d, go }: any) {
  const sum = (f: (c: any) => number) => d.courses.reduce((n: number, c: any) => n + f(c), 0);
  const items = d.user.role === "ADMIN"
    ? [["Users", d.users.length], ["Courses", d.courses.length], ["Enrollments", sum(c => c.enrollments.length)]]
    : d.user.role === "INSTRUCTOR"
    ? [["Courses", d.courses.length], ["Topics", sum(c => c.topics.length)], ["Assessments", sum(c => c.assessments.length)]]
    : [["Courses", d.courses.length], ["Assessments", sum(c => c.assessments.length)], ["Recommendations", d.recommendations.length]];
  const targets: Record<string, [string, string]> = {
    Users: ["Users", 'section[data-page="users"]'], Enrollments: ["Courses", 'section[data-page="courses"]'],
    Courses: d.user.role === "ADMIN" ? ["Courses", 'section[data-page="courses"]'] : ["Teach", ".picker"],
    Topics: ["Topics", "nav"], Assessments: ["Assessments", "nav"],
  };
  return <div className="cards">{items.map(([label, value]) => <button type="button" className="tile" key={label} onClick={() => go(...targets[label as string])}><b>{value}</b>{label}</button>)}</div>;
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
  return <div><button onClick={get}>Get AI study plan</button>{plan && <p className="why">{plan}</p>}</div>;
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
      return <section key={c.id}><h2>Leaderboard: {c.title}</h2>
        <table><tbody>{top.map((s, i) => <tr key={i}><td>{i + 1}</td><td>{s.name}</td><td>{s.percent}%</td></tr>)}</tbody></table></section>;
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
  }}>{dark ? "Light mode" : "Dark mode"}</button>;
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
    <button type="button" className="mat" onClick={() => setOpen(!open)}><small>{video ? "Video" : m.fileName ? "PDF" : "Notes"}</small><span>{m.title}</span><b>{open ? "Close" : "Open"}</b></button>
    {m.url && !video && <a href={m.url} target="_blank" rel="noreferrer"> Open link</a>}
    {open && <>
      {video && <iframe className="viewer" src={`https://www.youtube.com/embed/${video}?enablejsapi=1`} allowFullScreen />}
      {m.fileName && <><iframe className="viewer" src={"/api/file?id=" + m.id} /><a href={"/api/file?id=" + m.id} target="_blank">Open in new tab</a></>}
      {!video && !m.fileName && <article className="reader"><div>
        <button type="button" onClick={() => setOpen(false)}>← Back</button>
        <h2>{m.title}</h2><p>{m.content}</p>
      </div></article>}
    </>}
  </div>;
}

function Home({ d, go }: any) {
  const tests = d.courses.flatMap((c: any) => c.assessments.map((a: any) => {
    const t = a.attempt;
    const percent = t?.score != null ? Math.round((100 * t.score) / a.total) : null;
    const status = percent != null ? (t.score >= a.passingMarks ? "Pass" : "Fail") : t?.submitted ? "Waiting for results" : t ? "In progress" : "Not started";
    return { id: a.id, course: c.title, title: a.title, marks: percent != null ? `${t.score}/${a.total}` : "-", percent, status };
  }));
  const done = tests.filter((t: any) => t.percent != null);
  const average = done.length ? Math.round(done.reduce((n: number, t: any) => n + t.percent, 0) / done.length) + "%" : "-";
  const x = (i: number) => done.length === 1 ? 310 : 80 + (i * 460) / (done.length - 1);
  return <section data-page="home"><h2>My profile</h2>
    <p><b>{d.user.name}</b> · {d.user.email}</p>
    <div className="cards">{[["Courses", d.courses.length, "Learn"], ["Tests with results", done.length, "Quizzes"], ["Average score", average, "Progress"]].map(([label, value, to]) => <button type="button" className="tile" key={label} onClick={() => go(to)}><b>{value}</b>{label}</button>)}</div>
    <h3>Score trend</h3>
    {done.length ? <svg viewBox="0 0 600 220" style={{ width: "100%" }} role="img" aria-label="Line graph of test percentages">
      {[0, 50, 100].map(v => <g key={v}><line x1="40" x2="580" y1={180 - v * 1.5} y2={180 - v * 1.5} stroke="var(--line)" /><text x="0" y={184 - v * 1.5} fontSize="11" fill="var(--muted)">{v}%</text></g>)}
      <polyline fill="none" stroke="var(--blue2)" strokeWidth="3" points={done.map((t: any, i: number) => `${x(i)},${180 - t.percent * 1.5}`).join(" ")} />
      {done.map((t: any, i: number) => <g key={t.id}><circle cx={x(i)} cy={180 - t.percent * 1.5} r="6" fill="var(--orange)" />
        <text x={x(i)} y={168 - t.percent * 1.5} fontSize="12" textAnchor="middle" fill="var(--text)">{t.percent}%</text>
        <text x={x(i)} y="205" fontSize="11" textAnchor="middle" fill="var(--muted)">{t.course.slice(0, 14)}</text></g>)}
    </svg> : <p>No released results yet.</p>}
    <h3>My tests</h3>
    {tests.map((t: any) => <div key={t.id} className="testline" role="button" tabIndex={0} onClick={() => go("Quizzes")} onKeyDown={e => e.key === "Enter" && go("Quizzes")}>
      <div><b>{t.title}</b><small>{t.course}</small></div>
      <div className="bar"><i style={{ width: (t.percent ?? 0) + "%", background: t.status === "Fail" ? "#c62828" : "var(--blue2)" }} /></div>
      <span>{t.percent != null ? `${t.marks} · ${t.status}` : t.status}</span>
    </div>)}
  </section>;
}

// Builds a certificate image for a passed test, using the name shown in the header.
function certificate(title: string, score: number, total: number) {
  const name = document.querySelector("header b")?.textContent ?? "Student";
  const safe = (s: string) => s.replace(/[<>&]/g, "");
  const line = (y: number, size: number, text: string, color = "#1f2937") => `<text x="500" y="${y}" font-size="${size}" text-anchor="middle" font-family="Georgia" fill="${color}">${safe(text)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700"><rect width="1000" height="700" fill="#fff"/><rect x="24" y="24" width="952" height="652" fill="none" stroke="#0b3d91" stroke-width="10"/>${line(150, 48, "Certificate of Achievement", "#0b3d91")}${line(250, 22, "This certifies that")}${line(330, 44, name, "#e86f00")}${line(400, 22, "has passed")}${line(460, 32, title)}${line(530, 22, `Score: ${score}/${total}`)}${line(620, 18, "EduAssess AI · " + new Date().toLocaleDateString())}</svg>`;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  link.download = "certificate.svg";
  link.click();
}

// Course names first; one course opens at a time.
function Picker({ courses, sel, setSel, match }: any) {
  return <div className="picker">{sel
    ? <button type="button" onClick={() => setSel("")}>← All courses</button>
    : <><h2>Select a course</h2><div className="cards">{courses.filter((c: any) => match(c.title)).map((c: any) =>
        <button type="button" className="tile" key={c.id} onClick={() => setSel(c.id)}><b>{c.title}</b>{c.topics.length} topics</button>)}</div></>}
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
      {d.courses.filter((c: any) => match(c.title + c.code)).map((c: any) => <p key={c.id}>{c.code} {c.title}: {c.instructor.name}, {c.enrollments.length} students <button onClick={() => { const title = prompt("New course title", c.title); if (title) send("editCourse", { id: c.id, title }); }}>Edit</button> <button onClick={() => confirm("Delete course and its data?") && send("deleteCourse", { id: c.id })}>Delete</button></p>)}
    </section>
  </>;
}

function Instructor({ d, submit, send, match, go }: any) {
  const [sel, setSel] = useState("");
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
    <section data-page="topics"><h2>All topics</h2><div className="cards">
      {d.courses.flatMap((c: any) => c.topics.filter((t: any) => match(t.name + c.title)).map((t: any) =>
        <button type="button" className="tile" key={t.id} onClick={() => { setSel(c.id); go("Teach"); }}><b>{t.name}</b>{c.title} · {t.questions.length} questions</button>))}
    </div></section>
    <section data-page="assessments"><h2>All assessments</h2><div className="cards">
      {d.courses.flatMap((c: any) => c.assessments.filter((a: any) => match(a.title + c.title)).map((a: any) =>
        <button type="button" className="tile" key={a.id} onClick={() => { setSel(c.id); go("Teach"); }}><b>{a.title}</b>{c.title} · {a.attempts.length} attempts · {a.resultsReleased ? "Released" : "Not released"}</button>))}
    </div></section>
    <Picker courses={d.courses} sel={sel} setSel={setSel} match={match} />
    {d.courses.filter((c: any) => c.id === sel).map((c: any) => <section key={c.id} data-page="teach"><h2>{c.title}</h2>
      <div className="split"><div className="col">
      <form onSubmit={submit("addTopic", { courseId: c.id })}><input name="name" placeholder="New topic" /><button>Add topic</button></form>
      {c.topics.map((t: any) => <details key={t.id} name="teach-topic"><summary>{t.name} ({t.questions.length} questions)</summary>
        {t.materials.map((m: any) => <p key={m.id}><b>{m.title}</b> {m.fileName && <a href={"/api/file?id=" + m.id} target="_blank">PDF</a>} {m.url && <a href={m.url} target="_blank" rel="noreferrer">Video</a>} <button type="button" onClick={() => { const title = prompt("New title", m.title); if (title) send("editMaterial", { id: m.id, title }); }}>Edit</button> <button type="button" onClick={() => confirm("Delete this material?") && send("deleteMaterial", { id: m.id })}>Delete</button></p>)}
        <button type="button" onClick={() => confirm(`Delete topic "${t.name}" with its questions and materials?`) && send("deleteTopic", { id: t.id })}>Delete topic</button>
        <form onSubmit={(e: any) => {
          e.preventDefault();
          const form = e.target;
          send("addMaterial", { ...Object.fromEntries(new FormData(form)), topicId: t.id, fileData: form.dataset.pdf, fileName: form.dataset.name });
          form.reset(); delete form.dataset.pdf; delete form.dataset.name;
        }}><label>Upload PDF or TXT (max 3 MB)<input type="file" accept=".pdf,.txt" onChange={readFile} /></label><input name="title" placeholder="Material title" /><input name="url" placeholder="YouTube video link (optional)" /><textarea name="content" placeholder="Notes (filled from PDF; used by AI)" /><button>Add material</button></form>
        <form onSubmit={submit("generate", { topicId: t.id })}><select name="difficulty"><option>EASY</option><option>MEDIUM</option><option>HARD</option></select> <button>Generate with AI</button></form>
        {t.questions.filter((q: any) => match(q.text + q.status + q.difficulty)).map((q: any, n: number) => <form key={q.id} className={"qcard " + q.status} onSubmit={(e: any) => {
          e.preventDefault();
          const f = new FormData(e.target);
          send("review", { id: q.id, text: f.get("text"), options: f.getAll("option"), correctIndex: Number(f.get("correct")), explanation: f.get("explanation"), status: e.nativeEvent.submitter.value });
        }}>
          <div className="qhead"><b>Question {n + 1}</b><span>{q.difficulty}</span><span className="status">{q.status}</span></div>
          <textarea name="text" defaultValue={q.text} />
          <div className="opts">{q.options.map((o: string, i: number) => <label key={i} className={q.correctIndex === i ? "right" : ""}>{"ABCD"[i]}<input name="option" defaultValue={o} /></label>)}</div>
          <label>Correct option <select name="correct" defaultValue={q.correctIndex}>{[0, 1, 2, 3].map(i => <option key={i} value={i}>{"ABCD"[i]}</option>)}</select></label>
          <textarea name="explanation" defaultValue={q.explanation ?? ""} placeholder="Explanation (students see it after results)" />
          <button value="APPROVED">Save and approve</button> <button value="REJECTED">Reject</button>
          <label><input type="checkbox" disabled={q.status !== "APPROVED"} checked={picked.includes(q.id)} onChange={e => setPicked(e.target.checked ? [...picked, q.id] : picked.filter(x => x !== q.id))} /> Use in assessment</label>
        </form>)}
      </details>)}
      </div><div className="col">
      <h3>New assessment</h3>
      <form onSubmit={submit("addAssessment", { courseId: c.id, questionIds: picked.filter(id => c.topics.some((t: any) => t.questions.some((q: any) => q.id === id))) })}>
        <input name="title" placeholder="Title" /><input name="durationMinutes" type="number" placeholder="Minutes" /><input name="passingMarks" type="number" placeholder="Passing marks" /><button>Publish with ticked questions</button></form>
      {c.assessments.map((a: any) => <div key={a.id}><h4>{a.title} {a.resultsReleased ? "(released)" : <button onClick={() => send("release", { id: a.id })}>Release results</button>}</h4>
        <details><summary>{a.attempts.length} attempts</summary>{a.attempts.map((t: any) => <p key={t.id}>{t.student.name}: {t.submittedAt ? `${t.score}/${a.questions.length}` : "in progress"}</p>)}</details></div>)}
      </div></div>
    </section>)}
  </>;
}

function Student({ d, send, match, go }: any) {
  const [sel, setSel] = useState("");
  return <>
    <Home d={d} go={go} />
    <div data-page="progress"><Stats stats={d.stats} /></div>
    <section data-page="progress"><h2>Recommendations</h2>{d.recommendations.map((r: any) => <div key={r.id}><p>{r.reason}</p><Tips topicId={r.topicId} />{r.topic.materials.map((m: any) => <Material key={m.id} m={m} />)}</div>)}
      {!d.recommendations.length && <p>No recommendations now.</p>}</section>
    <Picker courses={d.courses} sel={sel} setSel={setSel} match={match} />
    {d.courses.filter((c: any) => c.id === sel).map((c: any) => <section key={c.id}><h2>{c.title}</h2>
      <div data-page="learn">{c.topics.filter((t: any) => match(t.name)).map((t: any) => <details key={t.id}><summary>{t.name}</summary>{t.materials.map((m: any) => <Material key={m.id} m={m} />)}</details>)}</div>
      <div data-page="quizzes">{[...c.topics.map((t: any) => t.name), "Course tests"].map((name: string) => {
        const list = c.assessments.filter((a: any) => match(a.title) && (a.topics.length === 1 ? a.topics[0] === name : name === "Course tests"));
        return list.length > 0 && <details key={name}><summary>{name} ({list.length})</summary>{list.map((a: any) => <Exam key={a.id} a={a} now={d.now} send={send} />)}</details>;
      })}</div>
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
    {a.released && t?.submitted && t.score >= a.passingMarks && <button type="button" onClick={() => certificate(a.title, t.score, a.total)}>Download certificate</button>}
    {t?.submitted && <p>{a.released ? `Score ${t.score}/${a.total}: ${t.score >= a.passingMarks ? "Pass" : "Fail"}` : "Submitted. Waiting for results."}</p>}
    {a.released && t?.submitted && (() => {
      const wrong: Record<string, number> = {};
      a.questions.forEach((q: any) => { if (t.answers[q.id] !== q.correctIndex) wrong[q.topic] = (wrong[q.topic] ?? 0) + 1; });
      const list = Object.entries(wrong);
      return <p className="why">{list.length ? "Improve: " + list.map(([k, n]) => `${k} (${n} mistake${n > 1 ? "s" : ""})`).join(", ") : "No mistakes. Great work!"}</p>;
    })()}
    {a.questions.map((q: any) => <fieldset key={q.id} disabled={!open}><legend>{q.text}</legend>
      {q.options.map((o: string, i: number) => <label key={i}><input type="radio" name={t.id + q.id} defaultChecked={t.answers[q.id] === i} onChange={() => send("answer", { attemptId: t.id, questionId: q.id, selectedIndex: i })} /> {o} {q.correctIndex === i && <b>✓ correct</b>} {a.released && t?.answers[q.id] === i && q.correctIndex !== i && <b className="wrong">✗ your answer</b>}</label>)}{q.explanation && <p className="why">{q.explanation}</p>}</fieldset>)}
    {open && <button onClick={() => confirm(`You answered ${Object.keys(t.answers).length} of ${a.total}. Submit now?`) && send("submit", { attemptId: t.id })}>Submit</button>}
  </div>;
}