CREATE TABLE IF NOT EXISTS tester_feedback (
  id INTEGER PRIMARY KEY,
  submitted_at TEXT NOT NULL,
  answers TEXT NOT NULL CHECK (json_valid(answers))
);
