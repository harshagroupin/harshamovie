/**
 * Impact Ticketing BlankScreenLayout & BlankScreenLayout_v1 Parser
 *
 * Per PDF Page 18 & 28-29:
 * - SeatLayout string contains semicolon-delimited cells: "x,y$t;"
 *   - x: 0-based row number
 *   - y: 1-based column number (1..ColMatrix)
 *   - t: either Alphabet Row Tag (e.g. "A", "AA") or Seat Number (e.g. "1", "10")
 *   - Missing (x, y) cells are aisles / empty spaces.
 * - GroupSeats (_v1) separates seat groups with '*' e.g.:
 *   "0,2$1;0,3$2;*0,4$3;0,5$4;"
 */

import type {
  ImpactBlankScreenLayout,
  ImpactBlockedSeat,
  SeatCell,
  SeatSection,
  SeatSectionRow,
} from "./types";
import type { ScreenLayout } from "@/lib/seat-layouts";

export function inferTierFromClassName(
  className: string
): "premium" | "gold" | "recliner" {
  const lower = (className || "").toLowerCase();
  if (lower.includes("reclin") || lower.includes("sofa") || lower.includes("loung") || lower.includes("vip")) {
    return "recliner";
  }
  if (lower.includes("gold") || lower.includes("royal") || lower.includes("club") || lower.includes("exec")) {
    return "gold";
  }
  return "premium";
}

function isRowTag(text: string): boolean {
  // Alphabetical row labels like "A", "B", "AA" (not purely numeric)
  return /^[A-Za-z]+$/.test(text.trim());
}

/**
 * Parse GroupSeats string into a map of "row,col" -> groupIndex
 */
function parseGroupMap(groupSeats?: string): Map<string, number> {
  const map = new Map<string, number>();
  if (!groupSeats || !groupSeats.trim()) return map;

  const groups = groupSeats.split("*");
  groups.forEach((group, groupIdx) => {
    const tokens = group.split(";").filter(Boolean);
    for (const token of tokens) {
      const dollarIdx = token.indexOf("$");
      if (dollarIdx === -1) continue;
      const coords = token.slice(0, dollarIdx).trim();
      map.set(coords, groupIdx);
    }
  });
  return map;
}

/**
 * Parse an Impact BlankScreenLayout into a structured SeatSection
 */
export function parseImpactBlankLayout(params: {
  layout: ImpactBlankScreenLayout;
  className: string;
  price: number;
  rateId?: number;
  blockedSeats: ImpactBlockedSeat[];
  localBookedSeatIds: Set<string>;
  webQuotaSeatTags?: string[] | null;
}): SeatSection {
  const {
    layout,
    className,
    price,
    rateId,
    blockedSeats,
    localBookedSeatIds,
    webQuotaSeatTags,
  } = params;

  const groupMap = parseGroupMap(layout.GroupSeats);

  // Build blocked lookup maps for this class
  const impactBlockedSet = new Set<string>();
  const socialDistancingSet = new Set<string>();

  for (const b of blockedSeats) {
    if (b.ClassID && b.ClassID !== layout.ClassID) continue;
    const key = `${String(b.Seat_Alpha).trim().toUpperCase()}-${b.Seat_Number}`;
    if (b.StatusFlag?.toUpperCase() === "D") {
      socialDistancingSet.add(key);
    }
    impactBlockedSet.add(key);
  }

  const webQuotaSet =
    webQuotaSeatTags && webQuotaSeatTags.length > 0
      ? new Set(webQuotaSeatTags.map((t) => t.trim().toUpperCase()))
      : null;

  // Parse all tokens "x,y$t;"
  const rowCellsMap = new Map<number, Map<number, string>>();
  const rowLabelMap = new Map<number, string>();
  let maxRow = Math.max(0, (layout.RowsMatrix || 1) - 1);
  let maxCol = Math.max(1, layout.ColMatrix || 1);

  const tokens = (layout.SeatLayout || "").split(";").filter(Boolean);
  for (const rawToken of tokens) {
    const token = rawToken.trim();
    const dollarIdx = token.indexOf("$");
    if (dollarIdx === -1) continue;

    const coords = token.slice(0, dollarIdx).trim();
    const text = token.slice(dollarIdx + 1).trim();
    const [xStr, yStr] = coords.split(",");
    const x = parseInt(xStr, 10);
    const y = parseInt(yStr, 10);

    if (Number.isNaN(x) || Number.isNaN(y) || !text) continue;

    if (x > maxRow) maxRow = x;
    if (y > maxCol) maxCol = y;

    if (isRowTag(text)) {
      if (!rowLabelMap.has(x)) {
        rowLabelMap.set(x, text.toUpperCase());
      }
      // Do not store row tag as a bookable seat cell
    } else {
      if (!rowCellsMap.has(x)) {
        rowCellsMap.set(x, new Map());
      }
      rowCellsMap.get(x)!.set(y, text);
    }
  }

  // Determine active column bounds (exclude pure label columns at far edges if empty)
  let minSeatCol = Infinity;
  let maxSeatCol = 0;
  for (const colMap of rowCellsMap.values()) {
    for (const col of colMap.keys()) {
      if (col < minSeatCol) minSeatCol = col;
      if (col > maxSeatCol) maxSeatCol = col;
    }
  }
  if (!Number.isFinite(minSeatCol)) {
    minSeatCol = 1;
    maxSeatCol = maxCol;
  }

  const rows: SeatSectionRow[] = [];
  let totalSeats = 0;
  let availableSeats = 0;

  for (let r = 0; r <= maxRow; r++) {
    const colMap = rowCellsMap.get(r);
    if (!colMap || colMap.size === 0) continue;

    const rowLabel = rowLabelMap.get(r) || String.fromCharCode(65 + r);
    const cells: SeatCell[] = [];

    for (let c = minSeatCol; c <= maxSeatCol; c++) {
      const seatNum = colMap.get(c);
      if (!seatNum) {
        cells.push({
          seatId: null,
          label: "",
          rowLabel,
          colIndex: c,
          isBlocked: false,
          isSocialDistancing: false,
          isWebQuotaAllowed: true,
        });
        continue;
      }

      const seatId = `${rowLabel}-${seatNum}`;
      const isSocialDistancing = socialDistancingSet.has(seatId);
      const isWebQuotaAllowed = webQuotaSet ? webQuotaSet.has(rowLabel) : true;
      const isBlocked =
        impactBlockedSet.has(seatId) ||
        localBookedSeatIds.has(seatId) ||
        !isWebQuotaAllowed;

      totalSeats++;
      if (!isBlocked) availableSeats++;

      cells.push({
        seatId,
        label: seatNum,
        rowLabel,
        colIndex: c,
        groupIndex: groupMap.get(`${r},${c}`),
        isBlocked,
        isSocialDistancing,
        isWebQuotaAllowed,
      });
    }

    rows.push({
      rowIndex: r,
      rowLabel,
      cells,
    });
  }

  return {
    classId: layout.ClassID,
    className: className || `Class ${layout.ClassID}`,
    tier: inferTierFromClassName(className),
    price,
    rateId,
    rowsMatrix: layout.RowsMatrix || rows.length,
    colMatrix: maxSeatCol - minSeatCol + 1,
    rows,
    totalSeats,
    availableSeats,
  };
}

/**
 * Convert local fallback SCREEN_LAYOUTS into the exact same SeatSection[] structure
 * so the Seat Selection UI is 100% unified whether powered by Impact API or local Supabase!
 */
export function buildLocalSeatSections(params: {
  layout: ScreenLayout;
  prices: { premium: number; gold: number; recliner: number; base: number };
  bookedSeats: Set<string>;
}): SeatSection[] {
  const { layout, prices, bookedSeats } = params;

  const tierConfigs: Array<{
    tier: "premium" | "gold" | "recliner";
    classId: number;
    className: string;
    price: number;
  }> = [
    { tier: "premium", classId: 1, className: "Premium", price: prices.premium || prices.base },
    { tier: "gold", classId: 2, className: "Gold", price: prices.gold || prices.base },
    { tier: "recliner", classId: 3, className: "Recliner", price: prices.recliner || prices.base },
  ];

  const sections: SeatSection[] = [];

  for (const cfg of tierConfigs) {
    const tierRows = layout.filter((r) => r.tier === cfg.tier);
    if (tierRows.length === 0) continue;

    let totalSeats = 0;
    let availableSeats = 0;
    let maxCols = 0;

    const rows: SeatSectionRow[] = tierRows.map((row, rowIdx) => {
      if (row.seats.length > maxCols) maxCols = row.seats.length;
      const cells: SeatCell[] = row.seats.map((seatId, colIdx) => {
        if (seatId === null) {
          return {
            seatId: null,
            label: "",
            rowLabel: row.id,
            colIndex: colIdx + 1,
            isBlocked: false,
            isSocialDistancing: false,
            isWebQuotaAllowed: true,
          };
        }
        const isBlocked = bookedSeats.has(seatId);
        totalSeats++;
        if (!isBlocked) availableSeats++;
        const seatNum = seatId.includes("-") ? seatId.split("-")[1] : seatId;

        return {
          seatId,
          label: seatNum,
          rowLabel: row.id,
          colIndex: colIdx + 1,
          isBlocked,
          isSocialDistancing: false,
          isWebQuotaAllowed: true,
        };
      });

      return {
        rowIndex: rowIdx,
        rowLabel: row.id,
        cells,
      };
    });

    sections.push({
      classId: cfg.classId,
      className: cfg.className,
      tier: cfg.tier,
      price: cfg.price,
      rowsMatrix: rows.length,
      colMatrix: maxCols,
      rows,
      totalSeats,
      availableSeats,
    });
  }

  return sections;
}
