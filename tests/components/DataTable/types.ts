// The admin lists' table. Its first column names each row, so a screen reader moving down a column
// hears which row it is in; a cell with no value shows one shared mark, so a card's label never stands alone;
// and a table with no rows says so in the shared empty state.

export type Row = { name: string; role: string };
