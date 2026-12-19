import { describe, expect, it } from "bun:test";

import {
	consola,
	createLogger,
	formatDate,
	formatDuration,
	formatSize,
} from "./log.js";

const DATE_FORMAT_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/u;

function createCaptureStream() {
	const chunks: string[] = [];
	const stream = {
		write(chunk: string) {
			chunks.push(chunk);
			return true;
		},
	} as unknown as NodeJS.WriteStream;
	return {
		stream,
		output: () => chunks.join(""),
		clear: () => {
			chunks.length = 0;
		},
	};
}

describe("log", () => {
	describe("createLogger", () => {
		it("creates a logger with default options", () => {
			const logger = createLogger();
			expect(logger).toBeDefined();
			expect(typeof logger.info).toBe("function");
			expect(typeof logger.success).toBe("function");
			expect(typeof logger.warn).toBe("function");
			expect(typeof logger.error).toBe("function");
			expect(typeof logger.start).toBe("function");
			expect(typeof logger.log).toBe("function");
			expect(typeof logger.debug).toBe("function");
			expect(typeof logger.box).toBe("function");
			expect(typeof logger.withTag).toBe("function");
		});

		it("creates a logger with custom name and tags output", () => {
			const stdout = createCaptureStream();
			const logger = createLogger({ name: "test-cli" });
			logger.options.stdout = stdout.stream;
			logger.options.formatOptions = { colors: false };

			logger.info("hello %s", "world");
			expect(stdout.output()).toContain("[test-cli]");
			expect(stdout.output()).toContain("hello world");
		});

		it("respects log level and level getter/setter", () => {
			const stdout = createCaptureStream();
			const stderr = createCaptureStream();
			const logger = createLogger({ level: 0 });
			logger.options.stdout = stdout.stream;
			logger.options.stderr = stderr.stream;
			logger.options.formatOptions = { colors: false };

			expect(logger.level).toBe(0);
			logger.info("hidden info");
			logger.warn("hidden warn");
			logger.box("hidden box");
			logger.error("shown error");
			expect(stdout.output()).toBe("");
			expect(stderr.output()).toContain("shown error");

			logger.level = 5;
			expect(logger.level).toBe(5);
			logger.debug("shown debug");
			logger.trace("shown trace");
			logger.log("plain log");
			expect(stdout.output()).toContain("shown debug");
			expect(stdout.output()).toContain("shown trace");
			expect(stdout.output()).toContain("plain log");

			stdout.clear();
			logger.withTag("sub").success("tagged ok");
			expect(stdout.output()).toContain("[sub]");
			expect(stdout.output()).toContain("tagged ok");
		});

		it("routes warn/error/fatal to stderr and info/success/box to stdout", () => {
			const stdout = createCaptureStream();
			const stderr = createCaptureStream();
			const logger = createLogger();
			logger.options.stdout = stdout.stream;
			logger.options.stderr = stderr.stream;

			logger.warn("careful");
			logger.fatal("boom");
			expect(stdout.output()).toBe("");
			expect(stderr.output()).toContain("careful");
			expect(stderr.output()).toContain("boom");

			logger.info("heads up");
			logger.success("done");
			expect(stdout.output()).toContain("heads up");
			expect(stdout.output()).toContain("done");
		});
	});

	describe("consola singleton", () => {
		it("honors mutable options.stdout redirection", () => {
			const prevStdout = consola.options.stdout;
			const prevFormat = consola.options.formatOptions;
			const captured = createCaptureStream();
			try {
				consola.options.stdout = captured.stream;
				consola.options.formatOptions = { colors: false };
				consola.info("redirected");
				expect(captured.output()).toContain("redirected");
			} finally {
				consola.options.stdout = prevStdout;
				consola.options.formatOptions = prevFormat;
			}
		});

		it("renders box for single string and option object", () => {
			const stdout = createCaptureStream();
			const logger = createLogger();
			logger.options.stdout = stdout.stream;
			logger.options.formatOptions = { colors: false };

			logger.box("hello");
			expect(stdout.output()).toContain("hello");
			expect(stdout.output()).toContain("┌");
			expect(stdout.output()).toContain("┘");

			stdout.clear();
			logger.box("line %d", 1);
			expect(stdout.output()).toContain("line 1");

			stdout.clear();
			logger.box({
				title: "Summary",
				message: "Line 1\nLine 2",
				style: { borderColor: "green", marginLeft: 0, padding: 1 },
			});
			const boxed = stdout.output();
			expect(boxed).toContain("Summary");
			expect(boxed).toContain("Line 1");
			expect(boxed).toContain("Line 2");
			expect(boxed).toContain("┌─ Summary");

			stdout.clear();
			logger.box({ title: "OnlyTitle" });
			expect(stdout.output()).toContain("OnlyTitle");

			stdout.clear();
			logger.options.formatOptions = { colors: true };
			logger.box({
				title: "Styled",
				message: "OK",
				style: { borderColor: "red", marginTop: 0, marginBottom: 0 },
			});
			expect(stdout.output()).toContain("Styled");
			expect(stdout.output()).toContain("OK");

			stdout.clear();
			logger.box({
				message: "UnknownColor",
				style: { borderColor: "custom" },
			});
			expect(stdout.output()).toContain("UnknownColor");
		});
	});

	describe("formatDuration", () => {
		it("formats milliseconds", () => {
			expect(formatDuration(0)).toBe("0ms");
			expect(formatDuration(1)).toBe("1ms");
			expect(formatDuration(500)).toBe("500ms");
			expect(formatDuration(999)).toBe("999ms");
		});

		it("formats seconds", () => {
			expect(formatDuration(1000)).toBe("1.0s");
			expect(formatDuration(1500)).toBe("1.5s");
			expect(formatDuration(59_999)).toBe("60.0s");
		});

		it("formats minutes and seconds", () => {
			expect(formatDuration(60_000)).toBe("1m 0s");
			expect(formatDuration(90_000)).toBe("1m 30s");
			expect(formatDuration(125_000)).toBe("2m 5s");
			expect(formatDuration(3_600_000)).toBe("60m 0s");
		});
	});

	describe("formatSize", () => {
		it("formats bytes", () => {
			expect(formatSize(0)).toBe("0 B");
			expect(formatSize(1)).toBe("1 B");
			expect(formatSize(1023)).toBe("1023 B");
		});

		it("formats kilobytes", () => {
			expect(formatSize(1024)).toBe("1.0 KB");
			expect(formatSize(1536)).toBe("1.5 KB");
			expect(formatSize(1_048_575)).toBe("1024.0 KB");
		});

		it("formats megabytes", () => {
			expect(formatSize(1_048_576)).toBe("1.00 MB");
			expect(formatSize(1_572_864)).toBe("1.50 MB");
			expect(formatSize(10_485_760)).toBe("10.00 MB");
		});

		it("formats gigabytes", () => {
			expect(formatSize(1_073_741_824)).toBe("1.00 GB");
			expect(formatSize(1_610_612_736)).toBe("1.50 GB");
		});
	});

	describe("formatDate", () => {
		it("formats ISO date string", () => {
			const result = formatDate("2026-04-06T12:30:45.000Z");
			// Result depends on timezone, just check format
			expect(result).toMatch(DATE_FORMAT_RE);
		});

		it("formats Date object", () => {
			const date = new Date(2026, 3, 6, 12, 30);
			const result = formatDate(date);
			expect(result).toBe("2026-04-06 12:30");
		});

		it("handles midnight correctly", () => {
			const date = new Date(2026, 0, 1, 0, 0);
			const result = formatDate(date);
			expect(result).toBe("2026-01-01 00:00");
		});
	});
});
