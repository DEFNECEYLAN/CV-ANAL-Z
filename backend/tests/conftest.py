# Establish the startup database before any app/model imports in any test file.
import os
os.environ["DATABASE_URL"] = "sqlite://"
