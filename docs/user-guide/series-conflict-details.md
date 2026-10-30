# Conflict details in the series editor

The series-template grid keeps a conflict block compact: it shows the occupied time, the conflicting series name and the detected reasons. Clicking the block opens a separate read-only dialog with the complete context of the conflicting regular slot.

The dialog shows the subject and lesson type, study plan, course, time and weeks, assigned teachers, room and one listener-composition field. It lists included study groups with their student counts when they exist; otherwise it shows the saved individual, stream, subgroup or other composition by name. The composition field also shows the total student count. Weeks are labelled as weekly or alternating. It does not change the template, the series or any lesson.

The full context is loaded only after a conflict block is opened. Results are cached in the editor by the pair `series_id` and `source_slot_id`, so reopening the same block does not add a database request. This avoids fetching teachers, rooms and groups for every visible conflict during initial grid rendering.

The dialog describes the conflicting `SeriesSlot`, not a generated `Schedule` instance. Thus it is consistent with the regular teacher, room and listener conflicts displayed by the template editor.

Study groups are resolved through `AudienceGroup` and the composition tree (`AudiencePart`), rather than through personal participant records. A group with a manually specified size and no personal composition is therefore shown normally.

The dialog uses `x_Series_PlanLoad` as the authoritative source for the study plan, term/course and listener composition. This keeps the context of a conflicting series tied to the same plan-load assignment that created it.

## Technical flow

`ScheduleGrid` groups busy intervals and passes the conflicting series/slot identifiers to `openConflictContext`. The editor invokes the server action `getSeriesConflictContext` only for cache misses. The action checks `schedule.edit` access to the timetable and runs `sql/fetch_series_conflict_context.sql` with parameters.

The SQL returns four result sets: slot context, teachers, root listener compositions and recursively resolved study groups. The involved tables are `Series`, `SeriesSlot`, `Prepod`, `x_Prepod_Series`, `x_Series_Audience`, `Audience`, `AudiencePart`, `AudienceGroup`, `Room`, `NewStud.dbo.Educ_Plan` and `NewStud.dbo.Group_Stud`.

## Checking in SSMS

Replace the sample identifiers with a regular conflicting slot from the same timetable, then run the contents of `sql/fetch_series_conflict_context.sql`:

```sql
DECLARE @timetable_id INT = 2204;
DECLARE @series_id INT = 1201;
DECLARE @source_slot_id INT = 2401;

-- paste the query part beginning with APP_QUERY_BEGIN from
-- sql/fetch_series_conflict_context.sql
```

The query is read-only and uses no personal participant rows to decide whether a study group exists.
