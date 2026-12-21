# FamilySearch visit list

Some FamilySearch images can only be seen in person: at an affiliate library, a FamilySearch Center or the Family History Library. The visit list keeps them in one place so the user can take it on a visit, and files the photos they bring back. The file is `paths.visits` (default `research/visits.jsonl`), one image per line.

## Adding an image

Add an image only when `familysearch.mjs` refused it and printed an access level. A sign-in or firewall answer ("not an access answer") is not a restriction: get a fresh token and check again later. The command refuses those, and "Open online" and "Staff only" too.

```
node <plugin>/bin/visits.mjs add FILM IMAGE[-IMAGE] --access "FamilySearch Center only" --purpose "1891 marriage of Rossi and Bianchi; bride's father's name" --ledger L42
```

- `FILM` is the digital film (DGS) number; `IMAGE` is the image number in the viewer. A range adds one item per image.
- `--access` is the text `familysearch.mjs` printed, word for word.
- `--purpose` says what to look for on the image and why, so the user can find it without you.
- `--ledger` names the ledger line the image would settle, if there is one.
- `--of` is the film's image count. It is read from the film's `images.txt` when that has been saved.
- Also add the record to the coverage file's "Not online" list, as before.

## Giving the user the list

`visits.mjs export` writes `visit-list.md` next to the visits file: open items by where they can be seen (affiliate library, Center, Church member), then by film, each image as "img X of N" with what to look for. Tell the user:
- Bring the list; at the Center, open each film in the FamilySearch viewer and go to the image number.
- Save the image if the viewer allows it. If it says view only, photograph the screen, the whole image, square on.
- Take one photo per image, in list order. A screen photo that shows the viewer's image number is easiest to match.

When they come back, match the photos to items in list order, and check each photo shows the film and image the item names before filing it. Ask the user about any you can't match.

## Filing photos they bring back

For each photo: `visits.mjs file PHOTO ID`. It copies the photo into the archive as that film's image (`familysearch/<film>/<film>-<image>.jpg`, HEIC turned into JPEG), marks the item done and prints what to look for. The user's original stays where it was. Then read it like any downloaded image (`SKILL.md`, "Every find"), update its ledger line and the coverage "Not online" row, and pick the branch up where the log left it.

If an image is no longer needed, or turns out to be online after all: `visits.mjs drop ID "reason"`.

## Commands

| Command | Does |
|---|---|
| `add FILM IMAGE[-IMAGE] --access TEXT --purpose TEXT [--of N] [--ledger ID] [--checked DATE]` | Adds images to the list |
| `list [--all]` | Prints the list (open items; `--all` adds done and dropped) |
| `export [FILE] [--all]` | Writes it to FILE (default: `visit-list.md` next to the visits file) |
| `file PHOTO ID` | Files a photo taken on a visit as item ID's image; marks it done |
| `drop ID REASON` | Takes an item off the list |
| `check` | Checks the file (the commit check does too) |
