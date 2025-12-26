import express from "express";
import cors from "cors";
import fs from "fs";

import { auth, allow } from "./middleware.js";

const app = express();
app.use(cors());
app.use(express.json());

const DB_PATH = new URL("./db.json", import.meta.url);

function readDB() {
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}
function writeDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}
function uid(prefix) {
  return prefix + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

/* ---------- AUTH ---------- */
app.post("/auth/login", (req, res) => {
  const { email, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ error: "Credenciais inválidas" });

  const token = `${user.id}|${user.role}`; // simples
  res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
});

/* ---------- TICKETS ---------- */
app.get("/tickets", auth, (req, res) => {
  const db = readDB();
  const { role, id } = req.user;

  let tickets = db.tickets;
  if (role === "CLIENT") tickets = tickets.filter(t => t.clientId === id);
  if (role === "TECH") tickets = tickets.filter(t => t.techId === id);

  res.json(tickets);
});

app.post("/tickets", auth, allow("CLIENT", "ADMIN"), (req, res) => {
  const { title, description, priority } = req.body;
  if (!title || !description || !priority) return res.status(400).json({ error: "Campos obrigatórios" });

  const db = readDB();
  const ticket = {
    id: uid("t_"),
    title,
    description,
    priority,
    status: "ABERTO",
    clientId: req.user.id,
    techId: null,
    createdAt: new Date().toISOString(),
    comments: []
  };

  db.tickets.unshift(ticket);
  writeDB(db);
  res.status(201).json(ticket);
});

app.patch("/tickets/:id/status", auth, allow("ADMIN", "TECH"), (req, res) => {
  const { status } = req.body;
  const valid = ["ABERTO", "EM_ANDAMENTO", "FECHADO"];
  if (!valid.includes(status)) return res.status(400).json({ error: "Status inválido" });

  const db = readDB();
  const t = db.tickets.find(x => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: "Chamado não encontrado" });

  // técnico só altera se for dele
  if (req.user.role === "TECH" && t.techId !== req.user.id) {
    return res.status(403).json({ error: "Chamado não atribuído a você" });
  }

  t.status = status;
  writeDB(db);
  res.json(t);
});

app.patch("/tickets/:id/assign", auth, allow("ADMIN"), (req, res) => {
  const { techId } = req.body;
  const db = readDB();
  const t = db.tickets.find(x => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: "Chamado não encontrado" });

  const tech = db.users.find(u => u.id === techId && u.role === "TECH");
  if (!tech) return res.status(400).json({ error: "Técnico inválido" });

  t.techId = techId;
  t.status = t.status === "ABERTO" ? "EM_ANDAMENTO" : t.status;
  writeDB(db);
  res.json(t);
});

app.post("/tickets/:id/comments", auth, (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "Mensagem obrigatória" });

  const db = readDB();
  const t = db.tickets.find(x => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: "Chamado não encontrado" });

  // regras de visibilidade:
  const { role, id } = req.user;
  const allowed =
    role === "ADMIN" ||
    (role === "CLIENT" && t.clientId === id) ||
    (role === "TECH" && t.techId === id);

  if (!allowed) return res.status(403).json({ error: "Sem permissão" });

  t.comments.push({ by: id, message, at: new Date().toISOString() });
  writeDB(db);
  res.json(t);
});

app.get("/users/techs", auth, allow("ADMIN"), (req, res) => {
  const db = readDB();
  res.json(db.users.filter(u => u.role === "TECH").map(u => ({ id: u.id, name: u.name })));
});

app.listen(3333, () => console.log("API rodando em http://localhost:3333"));
