"""Run once for each chosen database before deployment; creates no sample data."""
from app.database import engine
from app.schema import initialize_database,require_schema

def main():
    if engine.dialect.name=="postgresql":
        # Serialize explicit schema jobs. All deploys must use this same command.
        with engine.connect() as connection:
            connection.exec_driver_sql("SELECT pg_advisory_lock(742901)")
            try:initialize_database(engine)
            finally:
                connection.exec_driver_sql("SELECT pg_advisory_unlock(742901)")
    else:initialize_database(engine)
    require_schema(engine)
    print("Veritabanı şeması hazır. Kullanıcı veya ilan eklenmedi.")

if __name__=="__main__":main()
