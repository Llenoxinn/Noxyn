# Files

## Goal

Keep every syllabus and module off the portal: drop a file once, then read it in Noxyn. Part of the redesign (`/files`, `/files/:course`, `/files/:course/:id`). The owner approved, for this feature: Windows' own PDF renderer and text reader, a copy of each file in Noxyn's data folder, and two new tables. No new packages. G3 still holds: no file is ever committed to the repo.

## Built

- **Storage:** tables `Files` and `Highlights`; the copies are `%LOCALAPPDATA%\Noxyn\files\<guid>.<ext>`. Only `.pdf`, `.pptx`, `.ppt`, `.docx` and `.doc`, checked by content as well as name, at most 100 MB.
- **Reading:** `Files/noxyn-pdf.ps1` runs in Windows PowerShell 5.1 with `Windows.Data.Pdf` and `Windows.Media.Ocr`, one call at a time, with a timeout. Pages are rendered 1400 px wide and cached in `pages/` (at most 200 MB, least recently used dropped). The text behind a page is read by OCR, so a selection can be slightly wrong.
- **Syllabus:** week plan, grading and dates come from the text of the first 30 pages (`SyllabusParser`). Nothing is guessed. A week plan needs at least four week rows read with confidence, starting at week 1 or 2; a week that could not be read stays blank ("Week n") and its row is shown word for word under "As read from the page". With fewer than four, no plan is drawn and every week row is shown that way. Grading is shown as parts only when lines add up to 100; otherwise the lines with a percentage are shown word for word. A date needs a label and a year that is written or given by the semester. A month goes with the day after it in "Quiz 1 Feb 22"; a line that reads two ways is left out. The dates are checked in a dialog before they become tasks, due 23:59 Manila; a date outside the semester is listed but not ticked, and nothing can be added until the task list has loaded.
- **Cards:** "Drop it in" appends `Q:` and `A:` lines to the course note last written in, or starts one named after the file.
- **Slides and documents** have no pages in Noxyn; "Open outside" opens the copy.
- **Delete** moves the copy to `files-trash/` (kept 30 days) so Undo restores the file and its highlights, also after a restore has brought the row back. A file another program has open is not taken off: Noxyn says to close it first. A damaged or locked trash record is skipped when old ones are purged.
- **Backup:** the export holds the list of files and the highlights, not the files. After a restore, a listed file without its copy shows "That file moved out", with "Find it" and "Take it off". An export from before Files keeps the current list.

## API

`GET/POST /api/files` (the upload body is the file, `application/octet-stream`), `PUT /api/files/{id}/content`, `PATCH`/`DELETE /api/files/{id}`, `POST /api/files/trash/{trashId}/restore`, `GET /api/files/{id}/pages/{n}` and `/text`, `GET /api/files/{id}/syllabus`, `POST /api/files/{id}/open`, `GET/POST/DELETE /api/files/{id}/highlights`.

## Security

- The API has no login, so every `/api` request from another origin (`Sec-Fetch-Site`, or `Origin`) or addressed to a name other than `localhost`, `127.0.0.1` or `[::1]` is refused.
- The owner's file name is only text to show. Paths are made from server GUIDs, and a restore refuses any other stored name.
- Copies are marked as downloaded, so Office opens them in Protected View.

## Expected behaviors (checkable)

1. A dropped PDF appears in its course's binder, and after a restart it opens on the page you left.
2. A renamed program (`.pdf` that is not a PDF) is refused and nothing is kept.
3. A password-protected or damaged PDF is refused with a sentence saying which.
4. Delete then Undo leaves the export exactly as before.

## Out of scope

Search inside files, editing a file, rendering slides or documents, keeping files in backups.
