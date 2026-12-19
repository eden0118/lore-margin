# LoreMargin guide

## Find and edit notes

1. Under **Sidebar options → Source folders**, choose the folders for chapters, characters, worldbuilding, events, and foreshadowing. A new installation uses the current Vault.
2. Select a tab and search for a note. Choose **Open original note** to open it in Obsidian. Edit fields in Properties and write the body in Markdown.
3. To create notes from LoreMargin, first enable writing mode under **Sidebar options**. This does not restrict Obsidian’s editor. You can also create notes yourself and use Obsidian’s Templates core plugin to insert a template from the download’s `templates/` folder. Put those files in the folder configured for Templates, separate from your story sources.

The move button is in the sidebar header. **More tools** provides event arrangement and map links. Enable Obsidian’s Graph view core plugin to open a local graph. Map links open in Excalidraw.

## Foreshadowing

Create a separate `Foreshadowing` folder or choose one under **Source folders → Foreshadowing source**. Subfolders are included. Name each note after a plot thread, such as `The second bell.md`. No Properties are required. The bundled template uses the equivalent headings `已提及內容` and `預計發展`. You can also use the following English headings.

```markdown
## Mentions

- [[Chapter 01]] The keeper says the tower bell rings once each evening.
- [[Chapter 07]] The boatman hears a second bell after leaving the dock.

## Planned developments

- [ ] Reveal that the sound comes from the sunken city.
- [ ] Have the boatman discover its entrance.
```

Find the note by filename under **Foreshadowing**. Select **Open original note** to add mentions or check tasks in Obsidian. Use full paths for chapters with the same name. Plain text chapter names are fine too.

Only planned tasks count. A note with no tasks stays unplanned. Choose **Show all** to find resolved notes. Uncheck a task to reopen one. If a note needs review, check the order of the two unique level-two headings and use only `[ ]`, `[x]` or `[X]`.

## Settings from an older installation

If you used the Novel Desk trial, disable it and back up `.obsidian/plugins/novel-desk/data.json`. Install LoreMargin, then copy the backup to `.obsidian/plugins/lore-margin/data.json` before enabling it for the first time. If LoreMargin already has settings, back up both files before choosing which one to keep.

Your notes, attachments, and earlier exports do not need to move. LoreMargin does not copy old settings automatically. Reassign any old plugin hotkeys to LoreMargin in Obsidian.

## Notes and sources

| `nd-type` | Default source |
| --- | --- |
| `chapter` | `Chapter` |
| `character` | `Character` |
| `world-setting` | `Faction` |
| `event` | `StoryLine` |

Configure sources under Sidebar options. Paths are relative to the Vault and include subfolders. A source of `.` includes only Markdown files directly in the root. Chapter, character, and worldbuilding notes can be classified by folder. Set `nd-type` explicitly if sources overlap. Events require `nd-type: event`. Set `nd-archived: true` to hide a note from ordinary reference views without deleting it. No `nd-id` is required.

## Links

Quote wikilinks in YAML. Use Vault-relative paths for notes with the same name. Aliases change only the display text.

```yaml
nd-type: character
nd-image: "[[Attachments/portrait.png]]"
nd-families:
  - "[[Faction/Family/Family Name|Family Name]]"
```

| Field | Type and purpose |
| --- | --- |
| `nd-characters`, `nd-world-notes` | Lists of links to character and worldbuilding notes, respectively. |
| `nd-families`, `nd-countries`, `nd-territories` | Lists of links to families, polities, and territories. |
| `nd-organizations`, `nd-units` | Lists of organization and unit affiliations. Unit links must target notes classified as `unit`. |
| `nd-spouses`, `nd-parents`, `nd-siblings` | Lists of links to character notes. |
| `nd-serves` | List of links to the families or people a character serves. Does not imply membership. |
| `nd-related-notes` | General reference links with no specific relationship implied. |
| `nd-map-links` | List of links to Excalidraw drawings or elements. |

Relationships come from explicit links, not names, mentions in prose, or presumed inherited affiliations. Invalid and out-of-scope links are reported without changing the note.

## Characters and worldbuilding

- `nd-image` is optional text that links to one Vault attachment on a character card. PNG, JPEG, WebP, GIF, and AVIF are supported. If the image cannot load, the rest of the note remains readable. To show an image in the body as well, use a native embed such as `![[Attachments/portrait.png]]`.
- `nd-location` and `nd-role` are plain-text lists. Existing `nd-sex`, `nd-ao`, and `nd-level` fields still accept a single text value. General-purpose templates omit them.
- `nd-setting-kind` classifies worldbuilding notes. Built-in filters include `polity`, `territory`, `family`, `organization`, and `unit`. The legacy value `country` is grouped with `polity`. The link field remains `nd-countries`.
- `nd-info` is a short text summary. `nd-leaders` lists character links. Unit previews show filled summaries, leaders, and affiliations above the body. Leadership links do not establish membership.
- Other `nd-` properties can contain text, numbers, booleans, or simple lists. Use Properties and categories in the Characters tab to change display labels and grouping without changing notes. Open the original note for complex values or values beyond preview limits.

## Event arrangement

Open **More tools → Event arrangement** to see event cards. Enable writing mode in **Sidebar options**, then drag a card by its handle. Drop it on the top half of another card to move it before that card, or on the bottom half to move it after. You can also use **Move up** and **Move down**. The plugin saves the order without manual property edits. Use the drop areas at the ends of the list to move between pages.

Card order does not establish chronology. To edit dates, colors, or labels, choose **Native editing / Properties** on the card.

| Field | Type and purpose |
| --- | --- |
| `nd-time-kind` | Text. Use `point` (default), `period`, or `approx`. |
| `nd-year`, `nd-month`, `nd-day` | Integers in the story calendar. Month and day must be positive and require the preceding date parts. |
| `nd-end-year` | Integer for `period` only. Cannot precede the start year. |
| `nd-composition-order` | Nonnegative integer. Lower numbers come first. Does not establish chronology. |
| `nd-chapter` | One link to a chapter note. |
| `nd-characters`, `nd-world-notes`, `nd-regions` | Lists of links to characters, worldbuilding notes, and regions. |
| `nd-color`, `nd-label` | Quoted six-digit HEX color and optional text label. |

Event relationships are lists of links. Use `nd-before`, `nd-after`, `nd-continues` (continues from), `nd-causes`, `nd-same-time`, or `nd-parallel`. Leave unknown date parts blank.

### Event card colors

`nd-color` sets the stripe on the card’s leading edge. If omitted, the card uses the current theme’s accent color. `nd-label` displays a text label on the card. Colors have no built-in meanings. You can use them for a main storyline, subplot, or flashback. Add a label so readers don’t have to rely on color alone. Matching colors do not affect order or create relationships.

```yaml
nd-type: event
nd-composition-order: 20
nd-color: "#42A5A0"
nd-label: "Subplot"
```

## Relationships and local graphs

Enable Obsidian’s Graph view core plugin. In the sidebar’s **Relationships** tab, choose **Focus on a family** or **Note relationships**. Select a note and choose **Open and connect local graph**. Character and worldbuilding previews also offer **View in native graph**.

- **Focus on a family** shows the selected family and characters explicitly linked through `nd-families`. Set **Family highlight color** to highlight them. This does not change event cards, note properties, or global graph settings.
- **Note relationships** shows only direct relationships to the selected note. Switching focus modes requires reconnecting. Choose **Disconnect graph** to stop updates from the sidebar without closing the graph.

## Map links

Add Excalidraw drawing or element links to a note’s `nd-map-links` list, then open them from **More tools → Map links**. Edit the drawings in Excalidraw.
