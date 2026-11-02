import sqlite3

connection = sqlite3.connect("data/irmap.db")
connection.execute("update applications set stage = 'basvuru' where full_name = 'Can Demir'")
connection.commit()
print("ok")
