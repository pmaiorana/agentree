# FamilySearch visit list

Some FamilySearch images can only be seen in person: at an affiliate library, a FamilySearch Center or the Family History Library. The visit list keeps them in one place, `paths.visits` (default `research/visits.jsonl`), and serves two ways of getting them:

1. **Laptop at the Center:** the user brings the laptop, signs in to FamilySearch on the Center's network, and `visits.mjs fetch` downloads every open item into the archive.
2. **Printed list:** for images that are view only, or a visit without the laptop. `visits.mjs export` writes a list to take along; the user looks and photographs, and `visits.mjs file` puts the photos in the archive.

## Adding to the list

Add an item when `familysearch.mjs` refused an image and printed an access level, and the image could answer a research question. A sign-in or firewall answer ("not an access answer") is not a restriction: get a fresh token and check again later. The command refuses those, "Open online" and "Staff only".

```
node <plugin>/bin/visits.mjs add FILM IMAGE --access "FamilySearch Center only" --purpose "1891 marriage of Rossi and Bianchi; bride's father's name" --ledger L42
```

- One item is one image (`FILM 12`), a range (`FILM 12-15`), a whole film (`FILM` alone) or an image by id (`--ark 3:1:…` instead of FILM). `FILM` is the digital film (DGS) number; image numbers are the viewer's.
- `--access` is the text `familysearch.mjs` printed, word for word, or `"not checked"` when it isn't known.
- `--purpose` says what to look for and why, so the user can find it without you.
- `--priority` 1 (first) to 5; the default is 3. Highest value first: an image that could settle the research question is 1; a whole film to browse is 4 or 5. Change it with `visits.mjs priority ID N`.
- `--ledger` names the ledger line the image would settle, if there is one.
- Also add the record to the coverage file's "Not online" list, as before.

## Laptop at the Center

Before the visit, run `visits.mjs fetch --dry-run` and tell the user how many items it would fetch. At the Center, once they are signed in on its network, run `visits.mjs fetch` (`--at affiliate` at an affiliate library, which skips Center-only items). It takes the open items in priority order, downloads each through `familysearch.mjs` at the project's pace, and marks it done. It reads the list again before each item, so items can be added or reprioritized while it runs. It stops on a 429 (FamilySearch asking it to slow down); run it again after 30 minutes. Items it can't download stay open. Read the new images in the next session like any download.

## Printed list

`visits.mjs export` writes `visit-list.md` next to the visits file: open items by where they can be seen, then by film, in priority order, each as "img X of N" with what to look for and how: download (laptop) or photograph (view only). Tell the user:
- At the Center, open each film in the FamilySearch viewer and go to the image number.
- Save the image if the viewer allows it. If it says view only, photograph the screen, the whole image, square on, one photo per image, in list order. A photo that shows the viewer's image number is easiest to match.

When they come back, match the photos to items in list order and check each photo shows what the item names. Ask the user about any you can't match. For each photo: `visits.mjs file PHOTO ID` (for a range or whole film, add the image number: `visits.mjs file PHOTO ID IMAGE`). It copies the photo into the archive as that image (`familysearch/<film>/<film>-<image>.jpg`, HEIC turned into JPEG), closes the item once all its images are in, and prints what to look for. Then read it like any downloaded image (`SKILL.md`, "Every find"), update its ledger line and the coverage "Not online" row, and pick the branch up where the log left it.

If an item is no longer needed, or turns out to be online after all: `visits.mjs drop ID "reason"`.

## Commands

| Command | Does |
|---|---|
| `add FILM [IMAGE[-IMAGE]] --access TEXT --purpose TEXT [--priority 1-5] [--of N] [--ledger ID] [--checked DATE]` | Adds an item: an image, a range or a whole film |
| `add --ark ARK --access TEXT --purpose TEXT [...]` | Adds one image by its id |
| `fetch [--at center\|affiliate] [--dry-run]` | Downloads the open items on the laptop at the Center, in priority order |
| `export [FILE] [--all]` | Writes the printed list (default: `visit-list.md` next to the visits file) |
| `list [--all]` | Prints the list here (open items; `--all` adds done and dropped) |
| `file PHOTO ID [IMAGE]` | Files a photo taken on a visit |
| `priority ID N` | Sets an item's priority |
| `drop ID REASON` | Takes an item off the list |
| `check` | Checks the file (the commit check does too) |

Before this list existed, some projects kept their own (a queue file or a section of the log). `UPGRADING.md`, note 1, says how to move one over.
