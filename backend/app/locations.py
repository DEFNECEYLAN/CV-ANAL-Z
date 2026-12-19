"""Work mode is structured data; do not repeat legacy mode suffixes as cities."""
def job_location(location: str, work_mode: str | None) -> str:
    value = location.strip()
    if work_mode in {"onsite", "hybrid", "remote"} and "/" in value:
        city, suffix = value.rsplit("/", 1)
        if city.strip() and suffix.strip().casefold() in {"hibrit", "hybrid", "uzaktan", "remote", "onsite", "on-site", "iş yerinde", "i̇ş yerinde", "ofis"}:
            return city.strip()
    return value
