"""Deployment flags: do not treat a public Vercel Preview as local development."""
import os

ON_VERCEL=os.getenv("VERCEL")=="1"
DEPLOYED=ON_VERCEL and os.getenv("VERCEL_ENV")!="development"
PRODUCTION=os.getenv("APP_ENV")=="production" or DEPLOYED
