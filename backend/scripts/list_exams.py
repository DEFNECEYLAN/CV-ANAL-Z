import sqlite3

connection = sqlite3.connect("data/irmap.db")
for row in connection.execute(
    "select id, application_id, job_id, candidate_name, candidate_email, self_test, status, score from assessments"
):
    print(row)
