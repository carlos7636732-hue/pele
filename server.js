
const express = require("express");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const db = new Database("agendalab.db");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    teacher_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    activity TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE UNIQUE INDEX IF NOT EXISTS unique_booking_slot
  ON bookings(date, start_time);
`);

const slots = [
  { start: "07:00", end: "07:50" },
  { start: "07:50", end: "08:40" },
  { start: "08:40", end: "09:30" },
  { start: "10:35", end: "11:25" },
  { start: "11:25", end: "12:15" },
  { start: "12:25", end: "13:20" },
  { start: "13:20", end: "14:10" },
  { start: "14:10", end: "15:00" },
  { start: "15:15", end: "16:05" },
  { start: "16:05", end: "16:55" }
];

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return false;

  const parsed = new Date(`${date}T12:00:00`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date;
}

app.get("/api/slots", (req, res) => {
  res.json(slots);
});

app.get("/api/bookings", (req, res) => {
  const bookings = db.prepare(`
    SELECT *
    FROM bookings
    ORDER BY date, start_time
  `).all();

  res.json(bookings);
});

app.post("/api/bookings", (req, res) => {
  const date = String(req.body.date || "");
  const startTime = String(req.body.start_time || "");
  const teacherName = String(req.body.teacher_name || "").trim();
  const className = String(req.body.class_name || "").trim();
  const activity = String(req.body.activity || "").trim();

  const slot = slots.find(item => item.start === startTime);

  if (
    !validDate(date) ||
    !slot ||
    !teacherName ||
    !className ||
    !activity
  ) {
    return res.status(400).json({
      error: "Preencha todos os campos corretamente."
    });
  }

  if (
    teacherName.length > 100 ||
    className.length > 60 ||
    activity.length > 150
  ) {
    return res.status(400).json({
      error: "Um dos campos ultrapassou o limite permitido."
    });
  }

  try {
    const result = db.prepare(`
      INSERT INTO bookings (
        date,
        start_time,
        end_time,
        teacher_name,
        class_name,
        activity
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      date,
      slot.start,
      slot.end,
      teacherName,
      className,
      activity
    );

    res.status(201).json({
      success: true,
      id: Number(result.lastInsertRowid)
    });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return res.status(409).json({
        error: "Este horário já está reservado nessa data."
      });
    }

    res.status(500).json({
      error: "Não foi possível salvar o agendamento."
    });
  }
});

app.delete("/api/bookings/:id", (req, res) => {
  const result = db.prepare(`
    DELETE FROM bookings WHERE id = ?
  `).run(Number(req.params.id));

  if (!result.changes) {
    return res.status(404).json({
      error: "Agendamento não encontrado."
    });
  }

  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log("       AgendaLab iniciado");
  console.log("--------------------------------");
  console.log(`Acesse: http://localhost:${PORT}`);
});
