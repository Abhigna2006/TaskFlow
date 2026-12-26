const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
let tasks = [],
  charts = false,
  editing = 0,
  pending = false;
const team = ["Asha", "Dev", "Noor"],
  states = ["Ready", "Active", "Done"];
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const order = (a, b) =>
  a.priority - b.priority || a.due.localeCompare(b.due) || a.id - b.id;
const waiting = (t) =>
  t.parents
    .filter((id) => !tasks.some((x) => x.id === id && x.status === "Done"))
    .map((id) => "TF-" + id)
    .join(", ");
const blocked = (t) => !!waiting(t);
const overdue = (t) => t.due < day(0) && t.status !== "Done";
const load = (name) =>
  tasks
    .filter((t) => t.owner === name && t.status === "Active")
    .reduce((n, t) => n + t.hours, 0);
async function api(body) {
  const r = await fetch("/api/tasks", {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await r.json();
  if (!r.ok) throw Error(json.message || "Check your task details");
  return json;
}
const skills = {
  General: team,
  Backend: ["Dev", "Noor"],
  Frontend: ["Asha", "Noor"],
  Testing: ["Asha", "Dev"],
};
const limit = () => +$("#limit").value;
function localPlan() {
  const hours = Object.fromEntries(team.map((n) => [n, load(n)])),
    out = [];
  for (const t of tasks
    .filter((t) => t.status === "Ready" && !blocked(t))
    .sort(order)) {
    const owner = skills[t.skill]
      .filter((n) => hours[n] + t.hours <= limit())
      .sort((a, b) => hours[a] - hours[b])[0];
    if (owner) {
      out.push({ id: t.id, owner });
      hours[owner] += t.hours;
    }
  }
  return out;
}
function projection() {
  const open = tasks.filter((t) => t.status !== "Done"),
    remaining = new Set(open.map((t) => t.id)),
    ends = new Map(),
    paths = new Map();
  while (remaining.size) {
    let changed = false;
    for (const t of open)
      if (remaining.has(t.id) && t.parents.every((p) => !remaining.has(p))) {
        const longest = t.parents
          .filter((p) => ends.has(p))
          .sort((a, b) => ends.get(b) - ends.get(a))[0];
        paths.set(t.id, [...(paths.get(longest) || []), t.id]);
        ends.set(t.id, (ends.get(longest) || 0) + t.hours);
        remaining.delete(t.id);
        changed = true;
      }
    if (!changed) throw Error("Circular dependency");
  }
  return { ends, paths };
}
function timeline() {
  const { ends, paths } = projection();
  const items = tasks
    .filter((t) => ends.has(t.id))
    .sort((a, b) => ends.get(b.id) - ends.get(a.id));
  const peak = items.length ? ends.get(items[0].id) : 0;
  const path = peak ? paths.get(items[0].id) : [];
  return `<article class="wide"><small>CRITICAL PATH · ${peak} HOURS</small><h2>${path.map((id) => "TF-" + id).join(" → ") || "No open work"}</h2>
 <p class="muted">Earliest possible finish assuming 8 hours per calendar day starting today, parallel work and no staffing constraints. Red indicates a deadline at risk even under these assumptions.</p>
 ${items
   .reverse()
   .map((t) => {
     const end = ends.get(t.id),
       date = day(Math.ceil(end / 8) - 1);
     return `<div class="time"><div><b>TF-${t.id} · ${esc(t.title)}</b><div class="muted">${t.parents.map((id) => "TF-" + id).join(" + ") || "No prerequisites"}</div></div><div class="track"><div class="bar ${path.includes(t.id) ? "critical" : ""}" style="margin-left:${(100 * (end - t.hours)) / peak}%;width:${(100 * t.hours) / peak}%">${t.hours}h</div></div><div class="${date > t.due ? "late" : ""}">${date > t.due ? "At risk · " : ""}${date}<div class="muted">Due ${t.due}</div></div></div>`;
   })
   .join("")}</article>`;
}
function showPlan(plan) {
  const next = Object.fromEntries(team.map((n) => [n, load(n)]));
  const rows = tasks
    .filter((t) => t.status === "Ready")
    .sort(order)
    .map((t) => {
      const p = plan.find((x) => x.id === t.id);
      if (p) next[p.owner] += t.hours;
      return `<div class="foot"><span><b>TF-${t.id} · ${esc(t.title)}</b><br>${t.skill} · ${t.hours}h</span><b>${p ? p.owner + " · " + next[p.owner] + "h total" : blocked(t) ? "Blocked by " + waiting(t) : "No matching capacity"}</b></div>`;
    });
  $("#plan").innerHTML =
    `<div class="row"><h2>Assignment preview</h2><button id="dismiss">Close</button></div><p>${plan.length} proposed · ${limit()}h cap per person</p>${rows.join("") || "Queue empty"}<br><button class="primary" id="applyPlan" ${plan.length ? "" : "disabled"}>Apply assignments</button>`;
  $("#dismiss").onclick = () => $("#plan").close();
  $("#applyPlan").onclick = () => {
    $("#plan").close();
    update({ action: "schedule", capacity: limit(), expected: plan });
  };
  $("#plan").showModal();
}
async function preview() {
  try {
    if (!$("#limit").reportValidity()) return;
    const r = await fetch("/api/preview?capacity=" + limit());
    if (!r.ok) throw Error("Could not load preview");
    showPlan(await r.json());
  } catch (e) {
    $("#notice").textContent = e.message;
  }
}

function card(t) {
  const action = (a, s) =>
    `<button data-op="${a}" data-id="${t.id}">${s}</button>`;
  return `<article><div class="row"><span class="pill p${t.priority}">${["", "High", "Medium", "Low"][t.priority]}</span><span class="muted">${t.skill} · TF-${t.id}</span></div><h3>${esc(t.title)}</h3>
<div class="muted"><span class="${overdue(t) ? "late" : ""}">${overdue(t) ? "Overdue · " : ""}${new Date(t.due + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span> &nbsp; · &nbsp; ${t.hours}h</div>
<div class="foot"><b>${blocked(t) ? "Waiting for " + waiting(t) : t.owner || "Unassigned"}</b><div>${t.status === "Ready" ? action("edit", "Edit") + " " + action("delete", "Delete") : t.status === "Active" ? action("return", "Requeue") + " " + action("finish", "✓ Finish") : "✓ Completed"}</div></div></article>`;
}
function render() {
  const done = tasks.filter((t) => t.status === "Done").length;
  $("#stats").innerHTML = [
    ["Total tasks", tasks.length],
    ["Blocked", tasks.filter(blocked).length],
    ["Overdue", tasks.filter(overdue).length],
    ["Completed", done + " / " + tasks.length],
  ]
    .map(([k, v]) => `<div>${k}<b>${v}</b></div>`)
    .join("");
  $("#filters").style.display = charts ? "none" : "flex";
  $("#board").classList.toggle("selected", !charts);
  $("#analytics").classList.toggle("selected", charts === true);
  $("#timeline").classList.toggle("selected", charts === "timeline");
  if (charts === "timeline") {
    $("#content").innerHTML = timeline();
    return;
  }
  const total = team.reduce((n, x) => n + load(x), 0);
  if (charts) {
    $("#content").innerHTML = team
      .map(
        (x) =>
          `<article><h2>${x}</h2><b>${load(x)}h active</b><progress value="${load(x)}" max="${limit() || 1}"></progress>${limit()}h capacity · ${load(x) > limit() ? "Over limit" : limit() - load(x) + "h free"}<p>${tasks.filter((t) => t.status === "Done" && t.owner === x).length} completed · ${tasks.filter((t) => overdue(t) && t.owner === x).length} overdue</p></article>`,
      )
      .join("");
    return;
  }
  const rows = tasks
    .filter(
      (t) =>
        (!$("#priority").value || +$("#priority").value === t.priority) &&
        (t.title + " " + t.owner + " TF-" + t.id)
          .toLowerCase()
          .includes($("#search").value.toLowerCase()),
    )
    .sort(order);
  $("#content").innerHTML = states
    .map((s, i) => {
      const list = rows.filter((t) => t.status === s);
      return `<div class="lane"><h2>${["Queue", "In progress", "Completed"][i]} · ${list.length}</h2>${list.map(card).join("") || '<p class="muted">No tasks here</p>'}</div>`;
    })
    .join("");
}
async function update(body) {
  if (pending) return;
  pending = true;
  try {
    const before = tasks.filter((t) => t.status === "Active").length;
    tasks = await api(body);
    $("dialog").close();
    if (body?.action === "add") {
      $("#priority").value = "";
      $("#search").value = "";
      charts = false;
    }
    render();
    $("#notice").textContent =
      body?.action === "schedule"
        ? tasks.filter((t) => t.status === "Active").length -
          before +
          " tasks assigned. Blocked tasks stay in the queue."
        : body
          ? "Board updated. Preview the schedule to assign eligible work."
          : "Preview the schedule to assign queued tasks by priority, deadline and available capacity.";
  } catch (e) {
    if ($("dialog").open) alert(e.message);
    else $("#notice").textContent = e.message;
  } finally {
    pending = false;
  }
}
const f = $("form").elements;
function editor(t) {
  editing = t?.id || 0;
  $("dialog h2").textContent = editing ? "Edit task" : "New task";
  f.title.value = t?.title || "";
  f.priority.value = t?.priority || 2;
  f.hours.value = t?.hours || 3;
  f.due.value = t?.due || day(2);
  f.skill.value = t?.skill || "General";
  $("#checks").innerHTML =
    tasks
      .filter((x) => x.id !== editing)
      .map(
        (x) =>
          `<label><input type="checkbox" value="${x.id}" ${t?.parents.includes(x.id) ? "checked" : ""}> TF-${x.id} · ${esc(x.title)}</label>`,
      )
      .join("") || "No other tasks";
  $("dialog").showModal();
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  if (!f.title.value.trim()) return alert("Enter a task name");
  update({
    action: editing ? "edit" : "add",
    id: editing,
    title: f.title.value.trim(),
    priority: +f.priority.value,
    due: f.due.value,
    hours: +f.hours.value,
    parents: [...document.querySelectorAll("#checks input:checked")].map(
      (x) => +x.value,
    ),
    skill: f.skill.value,
  });
};
$("#close").onclick = () => $("dialog").close();
$("#add").onclick = () => editor();
$("#schedule").onclick = preview;
$("#timeline").onclick = () => {
  charts = "timeline";
  render();
};
$("#limit").onchange = render;
$("#content").onclick = (e) => {
  const { op, id } = e.target.dataset;
  if (op === "edit") editor(tasks.find((t) => t.id === +id));
  else if (op && (op !== "delete" || confirm("Delete this queued task?")))
    update({ action: op, id: +id });
};
$("#search").oninput = $("#priority").onchange = render;
$("#analytics").onclick = () => {
  charts = true;
  render();
};
$("#board").onclick = () => {
  charts = false;
  render();
};
update();
