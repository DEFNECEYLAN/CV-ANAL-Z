import sqlite3

connection = sqlite3.connect("data/irmap.db")
for row in connection.execute("select id, full_name, email, cv_filename, score, stage from applications"):
    print(row)
