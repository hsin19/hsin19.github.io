/** The numbers a project's `status` can use as `{name}`. The Worker looks them up and gives them to anyone. */
export const STAT_NAMES = [
    "appsOnline",
    "appsTotal",
    "backupHours",
    "uptimeDays",
    "teamsPushSeconds",
    "teamsMessages",
    "finchieJobs",
    "finchieFailures",
    "dependencyUpdates",
] as const;

export type StatName = (typeof STAT_NAMES)[number];

/** A number that is not known right now is left out. */
export type Stats = Partial<Record<StatName, number>>;
