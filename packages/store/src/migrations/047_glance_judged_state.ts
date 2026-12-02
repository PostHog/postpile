// Which PR state a glance judged (2026-12-02, DESIGN.md "Merged without
// your review" rule 4 and 5): OPEN, MERGED or CLOSED, from the snapshot
// that went into the prompt. A glance whose run started on the open PR
// can be stored after the merge, so its write time alone cannot say
// whether it judged the merged PR.
//
// DDL only: a nullable `ADD COLUMN` is instant at any size. Glances stored
// before stay NULL: the merged quiet read never clears on one, and the
// views fall back to comparing the write time with the merge.

export const version = 47;

export const sql = `
ALTER TABLE pr_glance ADD COLUMN judged_state TEXT;
`;
