/**
 * Logging utilities for CLI applications.
 *
 * Minimal zero-dependency logger with consola-compatible API surface
 * and additional formatting helpers.
 */

import { format } from "node:util";

import pc from "picocolors";

/**
 * Numeric log level matching consola semantics.
 */
export type LogLevel = 0 | 1 | 2 | 3 | 4 | 5 | (number & {});

export type BoxBorderColor =
	| "black"
	| "red"
	| "green"
	| "yellow"
	| "blue"
	| "magenta"
	| "cyan"
	| "white"
	| "gray";

export interface BoxStyleOptions {
	borderColor?: BoxBorderColor | (string & {});
	padding?: number;
	marginLeft?: number;
	marginTop?: number;
	marginBottom?: number;
}

export interface BoxMessage {
	title?: string;
	message?: string;
	style?: BoxStyleOptions;
	[key: string]: unknown;
}

export interface ConsolaOptions {
	level: LogLevel;
	stdout?: NodeJS.WriteStream;
	stderr?: NodeJS.WriteStream;
	tag?: string;
	formatOptions?: {
		date?: boolean;
		colors?: boolean;
		compact?: boolean | number;
		[key: string]: unknown;
	};
}

export type LogMethod = (message: unknown, ...args: unknown[]) => void;

export interface ConsolaInstance {
	options: ConsolaOptions;
	level: LogLevel;
	info: LogMethod;
	warn: LogMethod;
	error: LogMethod;
	fatal: LogMethod;
	success: LogMethod;
	fail: LogMethod;
	ready: LogMethod;
	start: LogMethod;
	log: LogMethod;
	debug: LogMethod;
	trace: LogMethod;
	verbose: LogMethod;
	box: (message: BoxMessage | string, ...args: unknown[]) => void;
	withTag: (tag: string) => ConsolaInstance;
}

export interface LoggerOptions {
	/** Logger name (shown in output) */
	name?: string;
	/** Log level (0=error/fatal, 1=warn, 2=log, 3=info, 4=debug, 5=trace, <0=silent) */
	level?: LogLevel;
}

const LOG_LEVELS = {
	fatal: 0,
	error: 0,
	warn: 1,
	log: 2,
	info: 3,
	success: 3,
	fail: 3,
	ready: 3,
	start: 3,
	box: 3,
	debug: 4,
	trace: 5,
	verbose: Number.POSITIVE_INFINITY,
} as const;

const ANSI_ESCAPE_RE = new RegExp(
	`${String.fromCharCode(0x1b)}\\[[0-?]*[ -/]*[@-~]`,
	"g",
);

const BORDER_COLORS: Record<BoxBorderColor, (s: string) => string> = {
	black: pc.black,
	red: pc.red,
	green: pc.green,
	yellow: pc.yellow,
	blue: pc.blue,
	magenta: pc.magenta,
	cyan: pc.cyan,
	white: pc.white,
	gray: pc.gray,
};

function stripAnsi(input: string): string {
	return input.replace(ANSI_ESCAPE_RE, "");
}

function colorize(
	text: string,
	colorFn: (s: string) => string,
	useColor: boolean,
): string {
	return useColor ? colorFn(text) : text;
}

function applyBorderColor(
	text: string,
	colorName: string | undefined,
	useColor: boolean,
): string {
	if (!useColor || !colorName) {
		return text;
	}
	const fn = BORDER_COLORS[colorName as BoxBorderColor];
	return fn ? fn(text) : text;
}

function isBoxMessage(value: unknown): value is BoxMessage {
	return (
		typeof value === "object" &&
		value !== null &&
		("message" in value || "title" in value)
	);
}

function renderBox(
	content: string,
	opts: BoxMessage | undefined,
	useColor: boolean,
): string {
	const style = opts?.style;
	const padding = Math.max(0, style?.padding ?? 2);
	const marginLeft = Math.max(0, style?.marginLeft ?? 1);
	const marginTop = Math.max(0, style?.marginTop ?? 1);
	const marginBottom = Math.max(0, style?.marginBottom ?? 1);
	const borderColor = style?.borderColor;
	const title = opts?.title;

	const lines = content.split("\n");
	const maxLineWidth = Math.max(
		0,
		...lines.map((line) => stripAnsi(line).length),
	);
	const titleWidth = title ? stripAnsi(title).length : 0;
	const innerWidth = Math.max(
		maxLineWidth + padding * 2,
		titleWidth > 0 ? titleWidth + 4 : 0,
	);

	const pad = " ".repeat(padding);
	const indent = " ".repeat(marginLeft);
	const paint = (text: string) => applyBorderColor(text, borderColor, useColor);

	const top = title
		? `${indent}${paint("┌─")} ${title} ${paint(`${"─".repeat(Math.max(1, innerWidth - titleWidth - 3))}┐`)}`
		: `${indent}${paint(`┌${"─".repeat(innerWidth)}┐`)}`;

	const body = lines.map((line) => {
		const trailing = " ".repeat(
			Math.max(0, innerWidth - padding * 2 - stripAnsi(line).length),
		);
		return `${indent}${paint("│")}${pad}${line}${trailing}${pad}${paint("│")}`;
	});

	const bottom = `${indent}${paint(`└${"─".repeat(innerWidth)}┘`)}`;

	return `${"\n".repeat(marginTop)}${[top, ...body, bottom].join("\n")}${"\n".repeat(marginBottom)}`;
}

function createConsolaInstance(
	initialOptions: Partial<ConsolaOptions> = {},
): ConsolaInstance {
	const options: ConsolaOptions = {
		level: initialOptions.level ?? LOG_LEVELS.info,
		stdout: initialOptions.stdout,
		stderr: initialOptions.stderr,
		tag: initialOptions.tag,
		formatOptions: initialOptions.formatOptions ?? {
			date: false,
			colors: true,
			compact: true,
		},
	};

	const usesColor = () => options.formatOptions?.colors !== false;

	const writeLine = (line: string, useStderr: boolean): void => {
		const stream = useStderr
			? (options.stderr ?? process.stderr)
			: (options.stdout ?? process.stdout);
		stream.write(`${line}\n`);
	};

	const emit = (
		level: number,
		symbol: string,
		colorFn: ((s: string) => string) | undefined,
		useStderr: boolean,
	): LogMethod => {
		return (message: unknown, ...args: unknown[]) => {
			if (options.level < level) {
				return;
			}
			const formatted = format(message, ...args);
			const useColor = usesColor();
			const parts: string[] = [];
			if (options.tag) {
				parts.push(colorize(`[${options.tag}]`, pc.gray, useColor));
			}
			if (symbol) {
				parts.push(colorFn ? colorize(symbol, colorFn, useColor) : symbol);
			}
			const prefix = parts.length > 0 ? `${parts.join(" ")} ` : "";
			writeLine(`${prefix}${formatted}`, useStderr);
		};
	};

	const box = (message: BoxMessage | string, ...args: unknown[]): void => {
		if (options.level < LOG_LEVELS.box) {
			return;
		}
		if (isBoxMessage(message)) {
			const body = message.message ?? "";
			writeLine(renderBox(body, message, usesColor()), false);
			return;
		}
		const content = format(message, ...args);
		writeLine(renderBox(content, undefined, usesColor()), false);
	};

	return {
		options,
		get level(): LogLevel {
			return options.level;
		},
		set level(next: LogLevel) {
			options.level = next;
		},
		fatal: emit(LOG_LEVELS.fatal, "✖", pc.red, true),
		error: emit(LOG_LEVELS.error, "✖", pc.red, true),
		warn: emit(LOG_LEVELS.warn, "⚠", pc.yellow, true),
		log: emit(LOG_LEVELS.log, "", undefined, false),
		info: emit(LOG_LEVELS.info, "ℹ", pc.cyan, false),
		success: emit(LOG_LEVELS.success, "✔", pc.green, false),
		fail: emit(LOG_LEVELS.fail, "✖", pc.red, false),
		ready: emit(LOG_LEVELS.ready, "✔", pc.green, false),
		start: emit(LOG_LEVELS.start, "◐", pc.magenta, false),
		debug: emit(LOG_LEVELS.debug, "›", pc.gray, false),
		trace: emit(LOG_LEVELS.trace, "›", pc.gray, false),
		verbose: emit(LOG_LEVELS.verbose, "·", pc.gray, false),
		box,
		withTag: (tag: string) =>
			createConsolaInstance({
				...options,
				tag,
			}),
	};
}

/**
 * Default consola-compatible logger instance.
 */
export const consola: ConsolaInstance = createConsolaInstance();

/**
 * Create a pre-configured consola-compatible logger instance.
 */
export function createLogger(options: LoggerOptions = {}): ConsolaInstance {
	const { name, level } = options;

	return createConsolaInstance({
		level: level ?? LOG_LEVELS.info,
		tag: name || undefined,
		formatOptions: {
			date: false,
			colors: true,
			compact: true,
		},
	});
}

/**
 * Format duration in human-readable form.
 *
 * @param ms - Duration in milliseconds
 * @returns Formatted string (e.g., "1.5s", "2m 30s")
 */
export function formatDuration(ms: number): string {
	if (ms < 1000) {
		return `${ms}ms`;
	}
	if (ms < 60_000) {
		return `${(ms / 1000).toFixed(1)}s`;
	}
	const min = Math.floor(ms / 60_000);
	const sec = Math.floor((ms % 60_000) / 1000);
	return `${min}m ${sec}s`;
}

/**
 * Format file size in human-readable form.
 *
 * @param bytes - Size in bytes
 * @returns Formatted string (e.g., "1.5 KB", "10.00 MB")
 */
export function formatSize(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	const kb = bytes / 1024;
	if (kb < 1024) {
		return `${kb.toFixed(1)} KB`;
	}
	const mb = kb / 1024;
	if (mb < 1024) {
		return `${mb.toFixed(2)} MB`;
	}
	const gb = mb / 1024;
	return `${gb.toFixed(2)} GB`;
}

/**
 * Format date in YYYY-MM-DD HH:mm format.
 *
 * @param input - ISO date string or Date object
 * @returns Formatted date string
 */
export function formatDate(input: string | Date): string {
	const d = typeof input === "string" ? new Date(input) : input;
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
