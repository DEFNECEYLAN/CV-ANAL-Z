from sqlalchemy import inspect,text,LargeBinary


def migrate_feature_fields(engine):
    additions={
        "users":{"email_verified_at":"TIMESTAMP","first_name":"VARCHAR(60)","last_name":"VARCHAR(60)","birth_date":"DATE","phone":"VARCHAR(32)"},
        "jobs":{"preferred_skills_json":"TEXT NOT NULL DEFAULT '[]'","work_mode":"VARCHAR(20) NOT NULL DEFAULT 'unspecified'","employment_type":"VARCHAR(20) NOT NULL DEFAULT 'unspecified'","application_deadline":"DATE"},
        "applications":{"cover_letter":"TEXT NOT NULL DEFAULT ''","cv_content":str(LargeBinary().compile(dialect=engine.dialect))},
        "recruiter_reviews":{"ratings_json":"TEXT NOT NULL DEFAULT '{}'"},
        "interviews":{"purpose":"VARCHAR(20) NOT NULL DEFAULT 'technical'"},
    }
    with engine.begin() as connection:
        if engine.dialect.name=="sqlite" and not connection.connection.driver_connection.in_transaction:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        inspector=inspect(connection)
        for table,fields in additions.items():
            if not inspector.has_table(table):continue
            columns={item["name"] for item in inspector.get_columns(table)}
            for name,definition in fields.items():
                if name not in columns:connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))
