import type {
	ExtensionAPI,
	KeybindingsManager,
	Theme,
} from "@oh-my-pi/pi-coding-agent";
import {
	Ellipsis,
	matchesKey,
	padding,
	parseSgrMouse,
	replaceTabs,
	truncateToWidth,
	visibleWidth,
	wrapTextWithAnsi,
	type Component,
	type TUI,
} from "@oh-my-pi/pi-tui";

type ReadingSection = {
	heading: string;
	body: string;
};

type ReadingAction = {
	id: string;
	label: string;
	description?: string;
};

const READING_PANEL_ACTION_TIMEOUT_MS = 15 * 60 * 1_000;

type ViewportState = {
	scrollOffset: number;
	maxOffset: number;
	firstLine: number;
	lastLine: number;
	atEnd: boolean;
};

export type ReadingDocumentLayout = {
	lines: string[];
	sectionStartLines: number[];
};

export function layoutDocumentSections(
	sections: ReadonlyArray<{ heading: string; body: string }>,
	innerWidth: number,
	styleHeading: (heading: string) => string = heading => heading,
): ReadingDocumentLayout {
	const width = Math.max(1, Math.floor(innerWidth));
	const lines: string[] = [];
	const sectionStartLines: number[] = [];

	for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex += 1) {
		const section = sections[sectionIndex];
		sectionStartLines.push(lines.length);
		const heading = styleHeading(replaceTabs(section.heading));
		lines.push(...wrapTextWithAnsi(heading, width));
		lines.push("");

		if (section.body.length > 0) {
			const bodyLines = section.body.replace(/\r\n?/g, "\n").split("\n");
			for (const bodyLine of bodyLines) {
				const sanitized = replaceTabs(bodyLine);
				if (sanitized.trim().length === 0) {
					lines.push("");
				} else {
					lines.push(...wrapTextWithAnsi(sanitized, width));
				}
			}
		}

		if (sectionIndex < sections.length - 1) lines.push("");
	}

	return { lines, sectionStartLines };
}

export function wrapDocumentLines(
	sections: ReadonlyArray<{ heading: string; body: string }>,
	innerWidth: number,
	styleHeading: (heading: string) => string = heading => heading,
): string[] {
	return layoutDocumentSections(sections, innerWidth, styleHeading).lines;
}

export type ReadingColumns = {
	sidebarWidth: number;
	documentWidth: number;
};

export function calculateReadingColumns(
	innerWidth: number,
	headings: readonly string[],
): ReadingColumns | undefined {
	const width = Math.max(1, Math.floor(innerWidth));
	const availableSidebar = width - 3 - 36;
	if (availableSidebar < 16) return undefined;

	const widestHeading = Math.max(
		0,
		...headings.map(heading => visibleWidth(replaceTabs(heading))),
	);
	const sidebarWidth = Math.min(
		28,
		availableSidebar,
		Math.max(16, widestHeading + 2),
	);
	return { sidebarWidth, documentWidth: width - 3 - sidebarWidth };
}

export function findActiveSectionIndex(
	sectionStartLines: readonly number[],
	scrollOffset: number,
): number {
	if (sectionStartLines.length === 0) return 0;

	const offset = Number.isFinite(scrollOffset)
		? Math.max(0, Math.floor(scrollOffset))
		: scrollOffset === Number.POSITIVE_INFINITY
			? Number.MAX_SAFE_INTEGER
			: 0;
	let activeIndex = 0;
	for (let index = 0; index < sectionStartLines.length; index += 1) {
		if (sectionStartLines[index] > offset) break;
		activeIndex = index;
	}
	return activeIndex;
}

export function renderOutlineRows(
	headings: readonly string[],
	activeIndex: number,
	viewportHeight: number,
	sidebarWidth: number,
	styleEntry: (entry: string, active: boolean) => string = entry => entry,
): string[] {
	const height = Math.max(1, Math.floor(viewportHeight));
	const width = Math.max(2, Math.floor(sidebarWidth));
	const clampedActiveIndex = Math.min(
		Math.max(0, headings.length - 1),
		Math.max(0, Math.floor(Number.isFinite(activeIndex) ? activeIndex : 0)),
	);
	const firstVisibleIndex = Math.min(
		Math.max(0, headings.length - height),
		Math.max(0, clampedActiveIndex - Math.floor(height / 2)),
	);
	const rows: string[] = [];

	for (let rowIndex = 0; rowIndex < height; rowIndex += 1) {
		const headingIndex = firstVisibleIndex + rowIndex;
		if (headingIndex >= headings.length) {
			rows.push(padding(width));
			continue;
		}

		const active = headingIndex === clampedActiveIndex;
		const prefix = active ? "› " : "  ";
		const label = truncateToWidth(
			replaceTabs(headings[headingIndex]),
			width - 2,
			Ellipsis.Omit,
		);
		const styled = truncateToWidth(
			styleEntry(prefix + label, active),
			width,
			Ellipsis.Omit,
		);
		rows.push(styled + padding(Math.max(0, width - visibleWidth(styled))));
	}

	return rows;
}

export function clampViewport(
	totalLines: number,
	viewportHeight: number,
	requestedOffset: number,
): ViewportState {
	const total = Math.max(0, Math.floor(totalLines));
	const height = Math.max(1, Math.floor(viewportHeight));
	const maxOffset = Math.max(0, total - height);
	const finiteOffset = Number.isFinite(requestedOffset)
		? Math.floor(requestedOffset)
		: requestedOffset > 0
			? maxOffset
			: 0;
	const scrollOffset = Math.min(maxOffset, Math.max(0, finiteOffset));

	return {
		scrollOffset,
		maxOffset,
		firstLine: total === 0 ? 0 : scrollOffset + 1,
		lastLine: total === 0 ? 0 : Math.min(total, scrollOffset + height),
		atEnd: scrollOffset === maxOffset,
	};
}

export function scrollDeltaFromInput(data: string): -1 | 0 | 1 {
	const wheel = parseSgrMouse(data)?.wheel;
	return wheel ?? 0;
}

class ScrollableReadingPanel implements Component {
	private scrollOffset = 0;
	private selectedActionIndex = 0;
	private viewportHeight = 3;
	private totalLines = 0;
	private maxOffset = 0;
	private finished = false;
	private actionTimeout: NodeJS.Timeout | undefined;
	private abortListenerAttached = false;

	private readonly onAbort = (): void => {
		this.finish(undefined);
	};

	constructor(
		private readonly tui: TUI,
		private readonly theme: Theme,
		private readonly keybindings: KeybindingsManager,
		private readonly title: string,
		private readonly sections: readonly ReadingSection[],
		private readonly actions: readonly ReadingAction[],
		private readonly done: (result: string | undefined) => void,
		private readonly signal: AbortSignal | undefined,
	) {
		if (signal) {
			signal.addEventListener("abort", this.onAbort, { once: true });
			this.abortListenerAttached = true;
			if (signal.aborted) queueMicrotask(this.onAbort);
		}
		this.actionTimeout = setTimeout(
			() => this.finish(this.actions[0].id),
			READING_PANEL_ACTION_TIMEOUT_MS,
		);
	}

	render(width: number): readonly string[] {
		const rowWidth = Math.max(1, Math.floor(width));
		const terminalRows = process.stdout.rows ?? 24;
		this.viewportHeight = Math.max(3, terminalRows - 6);
		const innerWidth = Math.max(1, rowWidth - 4);
		const headings = this.sections.map(section => section.heading);
		const columns = calculateReadingColumns(innerWidth, headings);
		let documentLines: string[];
		let sectionStartLines: number[] = [];

		if (columns) {
			const layout = layoutDocumentSections(
				this.sections,
				columns.documentWidth,
				heading => this.theme.fg("accent", heading),
			);
			documentLines = layout.lines;
			sectionStartLines = layout.sectionStartLines;
		} else {
			documentLines = wrapDocumentLines(
				this.sections,
				innerWidth,
				heading => this.theme.fg("accent", heading),
			);
		}
		this.totalLines = documentLines.length;

		const viewport = clampViewport(this.totalLines, this.viewportHeight, this.scrollOffset);
		this.scrollOffset = viewport.scrollOffset;
		this.maxOffset = viewport.maxOffset;

		const documentRows = documentLines.slice(
			this.scrollOffset,
			this.scrollOffset + this.viewportHeight,
		);
		while (documentRows.length < this.viewportHeight) documentRows.push("");

		let visibleLines = documentRows;
		if (columns) {
			const activeSectionIndex = findActiveSectionIndex(
				sectionStartLines,
				this.scrollOffset,
			);
			const outlineRows = renderOutlineRows(
				headings,
				activeSectionIndex,
				this.viewportHeight,
				columns.sidebarWidth,
				(entry, active) =>
					active
						? this.theme.fg("accent", this.theme.bold(entry))
						: this.theme.fg("muted", entry),
			);
			const separator = this.theme.fg("muted", " │ ");
			visibleLines = documentRows.map(
				(line, index) => outlineRows[index] + separator + line,
			);
		}

		const rows = [
			this.borderRow(rowWidth, "┌", "─", "┐"),
			this.frameRow(this.theme.fg("accent", this.theme.bold(this.title)), rowWidth),
			this.borderRow(rowWidth, "├", "─", "┤"),
			...visibleLines.map(line => this.frameRow(line, rowWidth)),
			this.frameRow(
				`Line ${viewport.firstLine}-${viewport.lastLine}/${this.totalLines}  ↑/↓ scroll  PgUp/PgDn page  Home/End`,
				rowWidth,
			),
			this.frameRow(this.renderActionHelp(viewport.atEnd), rowWidth),
			this.borderRow(rowWidth, "└", "─", "┘"),
		];

		return rows.map(row => truncateToWidth(row, rowWidth, Ellipsis.Omit));
	}

	handleInput(data: string): void {
		const beforeOffset = this.scrollOffset;
		const beforeAction = this.selectedActionIndex;
		this.applyViewportClamp();

		const scrollDelta = scrollDeltaFromInput(data);
		if (scrollDelta !== 0) {
			this.scrollOffset += scrollDelta;
		} else if (
			matchesKey(data, "escape") ||
			this.keybindings.matches(data, "app.interrupt")
		) {
			this.finish(undefined);
			return;
		}

		if (matchesKey(data, "up")) {
			this.scrollOffset -= 1;
		} else if (matchesKey(data, "down")) {
			this.scrollOffset += 1;
		} else if (matchesKey(data, "pageUp")) {
			this.scrollOffset -= Math.max(1, this.viewportHeight - 1);
		} else if (matchesKey(data, "pageDown")) {
			this.scrollOffset += Math.max(1, this.viewportHeight - 1);
		} else if (matchesKey(data, "home")) {
			this.scrollOffset = 0;
		} else if (matchesKey(data, "end")) {
			this.scrollOffset = this.maxOffset;
		} else if (matchesKey(data, "left") && this.isAtEnd()) {
			this.selectedActionIndex =
				(this.selectedActionIndex - 1 + this.actions.length) % this.actions.length;
		} else if (matchesKey(data, "right") && this.isAtEnd()) {
			this.selectedActionIndex = (this.selectedActionIndex + 1) % this.actions.length;
		} else if (matchesKey(data, "enter")) {
			if (this.isAtEnd()) {
				this.finish(this.actions[this.selectedActionIndex].id);
				return;
			}
			this.scrollOffset += Math.max(1, this.viewportHeight - 1);
		}

		this.applyViewportClamp();
		if (this.scrollOffset !== beforeOffset || this.selectedActionIndex !== beforeAction) {
			this.tui.requestRender();
		}
	}


	dispose(): void {
		this.finish(undefined);
	}

	private applyViewportClamp(): void {
		const viewport = clampViewport(this.totalLines, this.viewportHeight, this.scrollOffset);
		this.scrollOffset = viewport.scrollOffset;
		this.maxOffset = viewport.maxOffset;
	}

	private isAtEnd(): boolean {
		return this.scrollOffset === this.maxOffset;
	}

	private renderActionHelp(atEnd: boolean): string {
		if (!atEnd) return "Enter: next page • actions unlock at end";

		const actionLabels = this.actions.map((action, index) => {
			const label = ` ${replaceTabs(action.label)} `;
			return index === this.selectedActionIndex
				? this.theme.bg("selectedBg", this.theme.fg("text", label))
				: this.theme.fg("muted", label);
		});
		return `${actionLabels.join(" ")}  ←/→ choose • Enter accept • Esc close`;
	}

	private frameRow(content: string, width: number): string {
		if (width < 4) return truncateToWidth(content, width, Ellipsis.Omit, true);
		const innerWidth = width - 4;
		const inner = truncateToWidth(content, innerWidth, Ellipsis.Omit, true);
		return truncateToWidth(`│ ${inner} │`, width, Ellipsis.Omit);
	}

	private borderRow(width: number, left: string, fill: string, right: string): string {
		if (width === 1) return fill;
		return truncateToWidth(`${left}${fill.repeat(Math.max(0, width - 2))}${right}`, width, Ellipsis.Omit);
	}

	private finish(result: string | undefined): void {
		if (this.finished) return;
		this.finished = true;
		if (this.actionTimeout !== undefined) {
			clearTimeout(this.actionTimeout);
			this.actionTimeout = undefined;
		}
		if (this.abortListenerAttached && this.signal) {
			this.signal.removeEventListener("abort", this.onAbort);
			this.abortListenerAttached = false;
		}
		this.done(result);
	}
}

export default function scrollableReadingPanelExtension(pi: ExtensionAPI): void {
	const { z } = pi.zod;

	pi.registerTool({
		name: "show_reading_panel",
		label: "Reading Panel",
		description: "Show detailed content in a focused scrollable panel. After five minutes without a selection, return its first action.",
		parameters: z.object({
			title: z.string().min(1),
			sections: z
				.array(
					z.object({
						heading: z.string().min(1),
						body: z.string(),
					}),
				)
				.min(1),
			actions: z
				.array(
					z.object({
						id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
						label: z.string().min(1),
						description: z.string().optional(),
					}),
				)
				.min(1)
				.max(5),
		}),
		loadMode: "essential",
		approval: "read",
		hidden: false,
		defaultInactive: false,
		deferrable: false,
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			if (!ctx.hasUI) {
				return {
					content: [{ type: "text", text: "Reading Panel requires interactive TUI mode" }],
					details: { actionId: null },
					isError: true,
				};
			}

			if (signal?.aborted) {
				return {
					content: [{ type: "text", text: "Reading panel closed without selection" }],
					details: { actionId: null },
				};
			}

			const actionId = await ctx.ui.custom<string | undefined>(
				(tui, theme, keybindings, done) =>
					new ScrollableReadingPanel(
						tui,
						theme,
						keybindings,
						params.title,
						params.sections,
						params.actions,
						done,
						signal,
					),
				{ overlay: true, fullscreen: true, mouseTracking: true },
			);

			if (actionId === undefined) {
				return {
					content: [{ type: "text", text: "Reading panel closed without selection" }],
					details: { actionId: null },
				};
			}

			return {
				content: [{ type: "text", text: `Selected action: ${actionId}` }],
				details: { actionId },
			};
		},
	});
}
