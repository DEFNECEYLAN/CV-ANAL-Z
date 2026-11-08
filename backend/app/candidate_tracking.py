from sqlalchemy import inspect, text


def migrate_candidate_ownership(engine):
    columns={col["name"] for col in inspect(engine).get_columns("applications")}
    if "candidate_user_id" in columns:
        return
    with engine.begin() as connection:
        if engine.dialect.name=="sqlite" and not connection.connection.driver_connection.in_transaction:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        connection.execute(text("ALTER TABLE applications ADD COLUMN candidate_user_id INTEGER REFERENCES users(id)"))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_applications_candidate_user_id ON applications(candidate_user_id)"))
        # Link only accounts already present at this one-time transition. A new
        # account created later cannot claim an unmatched imported application.
        connection.execute(text("""UPDATE applications SET candidate_user_id=(
            SELECT users.id FROM users WHERE lower(users.email)=lower(trim(applications.email)) LIMIT 1)
            WHERE candidate_user_id IS NULL"""))


def owns_exam(exam,user):
    if exam.application:
        return exam.application.candidate_user_id==user["user_id"]
    return exam.candidate_email==user["sub"]
