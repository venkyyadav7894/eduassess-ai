"use client";
import { useEffect, useState } from "react";

export default function Page() {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [find, setFind] = useState("");
  const load = async () => setD(await (await fetch("/api/data", { cache: "no-store" })).json());
  useEffect(() => { load(); }, []);
  async function send(action: string, body: object = {}) {
    setMsg("Working...");
    const r = await fetch("/api/" + action, { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    setMsg(j.error ?? "");
    await load();
  }
  const submit = (action: string, extra = {}) => (e: any) => {
    e.preventDefault();
    send(action, { ...Object.fromEntries(new FormData(e.target)), ...extra });
  };
  if (!d) return <p>Loading...</p>;
  if (!d.user) return <div className="landing">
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
  const match = (s: string) => s.toLowerCase().includes(find.toLowerCase());
  return <main>
    <header><div className="logo">Edu<span>Assess</span> AI</div>
      <div><b>{d.user.name}</b> <em>{d.user.role}</em> <button onClick={() => send("logout")}>Log out</button></div></header>
    <div className="banner"><h1>Hello, {d.user.name} 👋</h1><p>{d.user.role === "ADMIN" ? "Manage your institute from one place." : d.user.role === "INSTRUCTOR" ? "Create assessments and follow student progress." : "Keep learning. Every quiz makes you stronger."}</p></div>
    <Cards d={d} />
    <input placeholder="🔍 Search..." value={find} onChange={e => setFind(e.target.value)} />
    <p role="status">{msg}</p>
    {d.user.role === "ADMIN" && <Admin d={d} submit={submit} send={send} match={match} />}
    {d.user.role === "INSTRUCTOR" && <Instructor d={d} submit={submit} send={send} match={match} />}
    {d.user.role === "STUDENT" && <Student d={d} send={send} match={match} />}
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

const Options = ({ list }: any) => list.map((x: any) => <option key={x.id} value={x.id}>{x.name ?? x.title}</option>);
const Stats = ({ stats }: any) => <section><h2>Topic-wise performance</h2>
  {stats.map((s: any) => <div key={s.topicId}>{s.topic}: {s.percent}% <progress value={s.percent} max={100} /></div>)}
  {!stats.length && <p>No results yet.</p>}</section>;

function Admin({ d, submit, send, match }: any) {
  return <>
    <section><h2>Users</h2>
      <form onSubmit={submit("addUser")}><input name="name" placeholder="Name" /><input name="email" placeholder="Email" /><input name="password" type="password" placeholder="Password (8+)" />
        <select name="role"><option>STUDENT</option><option>INSTRUCTOR</option><option>ADMIN</option></select> <button>Add user</button></form>
      {d.users.filter((u: any) => match(u.name + u.email + u.role)).map((u: any) => <p key={u.id}>{u.name}, {u.email}, {u.role} <button onClick={() => confirm("Delete user?") && send("deleteUser", { id: u.id })}>Delete</button></p>)}
    </section>
    <section><h2>Courses</h2>
      <form onSubmit={submit("addCourse")}><input name="title" placeholder="Title" /><input name="code" placeholder="Code" />
        <select name="instructorId"><Options list={d.users.filter((u: any) => u.role === "INSTRUCTOR")} /></select> <button>Add course</button></form>
      <form onSubmit={submit("enroll")}><select name="studentId"><Options list={d.users.filter((u: any) => u.role === "STUDENT")} /></select> <select name="courseId"><Options list={d.courses} /></select> <button>Enroll</button></form>
      {d.courses.filter((c: any) => match(c.title + c.code)).map((c: any) => <p key={c.id}>{c.code} {c.title}: {c.instructor.name}, {c.enrollments.length} students <button onClick={() => confirm("Delete course and its data?") && send("deleteCourse", { id: c.id })}>Delete</button></p>)}
    </section>
  </>;
}

function Instructor({ d, submit, send, match }: any) {
  const [picked, setPicked] = useState<string[]>([]);
  const report = () => {
    const rows = [["Course", "Assessment", "Student", "Score", "Total", "Result"]];
    d.courses.forEach((c: any) => c.assessments.forEach((a: any) => a.attempts.filter((t: any) => t.submittedAt).forEach((t: any) =>
      rows.push([c.title, a.title, t.student.name, t.score, a.questions.length, t.score >= a.passingMarks ? "Pass" : "Fail"]))));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n")]));
    link.download = "report.csv"; link.click();
  };
  return <>
    <Stats stats={d.stats} /><button onClick={report}>Download CSV report</button>
    {d.courses.map((c: any) => <section key={c.id}><h2>{c.title}</h2>
      <form onSubmit={submit("addTopic", { courseId: c.id })}><input name="name" placeholder="New topic" /><button>Add topic</button></form>
      {c.topics.map((t: any) => <details key={t.id}><summary>{t.name} ({t.questions.length} questions)</summary>
        {t.materials.map((m: any) => <p key={m.id}><b>{m.title}</b>: {m.content}</p>)}
        <form onSubmit={submit("addMaterial", { topicId: t.id })}><input name="title" placeholder="Material title" /><textarea name="content" placeholder="Material text" /><button>Add material</button></form>
        <form onSubmit={submit("generate", { topicId: t.id })}><select name="difficulty"><option>EASY</option><option>MEDIUM</option><option>HARD</option></select> <button>Generate with AI</button></form>
        {t.questions.filter((q: any) => match(q.text + q.status + q.difficulty)).map((q: any) => <form key={q.id} onSubmit={(e: any) => {
          e.preventDefault();
          const f = new FormData(e.target);
          send("review", { id: q.id, text: f.get("text"), options: f.getAll("option"), correctIndex: Number(f.get("correct")), status: e.nativeEvent.submitter.value });
        }}><hr />
          <label><input type="checkbox" disabled={q.status !== "APPROVED"} checked={picked.includes(q.id)} onChange={e => setPicked(e.target.checked ? [...picked, q.id] : picked.filter(x => x !== q.id))} /> Use in assessment ({q.status}, {q.difficulty})</label>
          <textarea name="text" defaultValue={q.text} />
          {q.options.map((o: string, i: number) => <input key={i} name="option" defaultValue={o} />)}
          <label>Correct option <select name="correct" defaultValue={q.correctIndex}>{[0, 1, 2, 3].map(i => <option key={i} value={i}>{i + 1}</option>)}</select></label>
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
    <Stats stats={d.stats} />
    <section><h2>Recommendations</h2>{d.recommendations.map((r: any) => <div key={r.id}><p>{r.reason}</p>{r.topic.materials.map((m: any) => <p key={m.id}><b>{m.title}</b>: {m.content}</p>)}</div>)}
      {!d.recommendations.length && <p>No recommendations now.</p>}</section>
    {d.courses.map((c: any) => <section key={c.id}><h2>{c.title}</h2>
      {c.topics.filter((t: any) => match(t.name)).map((t: any) => <details key={t.id}><summary>{t.name}</summary>{t.materials.map((m: any) => <p key={m.id}><b>{m.title}</b>: {m.content}</p>)}</details>)}
      {c.assessments.filter((a: any) => match(a.title)).map((a: any) => <Exam key={a.id} a={a} now={d.now} send={send} />)}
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
    {open && left !== null && <b>Time left: {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>}
    {t?.submitted && <p>{a.released ? `Score ${t.score}/${a.total}: ${t.score >= a.passingMarks ? "Pass" : "Fail"}` : "Submitted. Waiting for results."}</p>}
    {a.questions.map((q: any) => <fieldset key={q.id} disabled={!open}><legend>{q.text}</legend>
      {q.options.map((o: string, i: number) => <label key={i}><input type="radio" name={t.id + q.id} defaultChecked={t.answers[q.id] === i} onChange={() => send("answer", { attemptId: t.id, questionId: q.id, selectedIndex: i })} /> {o} {q.correctIndex === i && "✓ correct"}</label>)}</fieldset>)}
    {open && <button onClick={() => send("submit", { attemptId: t.id })}>Submit</button>}
  </div>;
}