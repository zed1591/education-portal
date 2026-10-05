-- +goose Up
WITH seeded_students AS (
  SELECT id, student_number, academic_status
  FROM students
  WHERE student_number BETWEEN 'TNU-ST-1201' AND 'TNU-ST-1230'
), clearance_seed AS (
  SELECT
    st.id AS student_id,
    office,
    CASE
      WHEN office IN ('Department', 'Library') THEN 'Cleared'
      WHEN office = 'Finance' AND st.academic_status = 'Graduation review' THEN 'Outstanding balance'
      WHEN office = 'Finance' THEN 'Pending'
      WHEN office = 'Registrar' AND st.academic_status = 'Graduation review' THEN 'Pending final clearance'
      ELSE 'Pending'
    END AS status,
    CASE
      WHEN office = 'Finance' AND st.academic_status = 'Graduation review' THEN 450.00
      ELSE 0.00
    END AS balance_amount,
    CASE
      WHEN office = 'Finance' AND st.academic_status = 'Graduation review' THEN 'Graduation clearance balance'
      ELSE ''
    END AS notes
  FROM seeded_students st
  CROSS JOIN (VALUES ('Department'), ('Library'), ('Finance'), ('Registrar')) AS offices(office)
)
INSERT INTO clearance_records (student_id, office, status, balance_amount, notes)
SELECT student_id, office, status, balance_amount, notes
FROM clearance_seed
ON CONFLICT (student_id, office) DO NOTHING;

WITH seeded_students AS (
  SELECT id, student_number, academic_status
  FROM students
  WHERE student_number BETWEEN 'TNU-ST-1201' AND 'TNU-ST-1230'
)
INSERT INTO graduation_records (student_id, status, eligible, notes)
SELECT
  st.id,
  CASE WHEN st.academic_status = 'Graduation review' THEN 'Pending clearance' ELSE 'Not eligible' END,
  false,
  CASE WHEN st.academic_status = 'Graduation review' THEN 'Awaiting finance clearance' ELSE '' END
FROM seeded_students st
ON CONFLICT (student_id) DO NOTHING;

-- +goose Down
DELETE FROM graduation_records
WHERE student_id IN (
  SELECT id FROM students WHERE student_number BETWEEN 'TNU-ST-1201' AND 'TNU-ST-1230'
);

DELETE FROM clearance_records
WHERE student_id IN (
  SELECT id FROM students WHERE student_number BETWEEN 'TNU-ST-1201' AND 'TNU-ST-1230'
);
