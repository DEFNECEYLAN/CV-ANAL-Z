import sqlite3

connection = sqlite3.connect("data/irmap.db")
connection.execute("delete from exam_answers where question_id in (select id from exam_questions where assessment_id = 3)")
connection.execute("delete from exam_questions where assessment_id = 3")
connection.execute("delete from assessments where id = 3")
connection.commit()
print("cleared")
