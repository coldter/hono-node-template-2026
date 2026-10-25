import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// oxlint-disable-next-line vitest/require-top-level-describe -- global setup hook, not a test suite
afterEach(() => {
  cleanup();
});

const localStorageMock = {
  clear: vi.fn<() => void>(),
  getItem: vi.fn<(key: string) => string | null>(),
  key: vi.fn<(index: number) => string | null>(),
  length: 0,
  removeItem: vi.fn<(key: string) => void>(),
  setItem: vi.fn<(key: string, value: string) => void>(),
};

Object.defineProperty(window, "localStorage", { value: localStorageMock });

Object.defineProperty(window, "matchMedia", {
  value: vi
    .fn<(query: string) => MediaQueryList>()
    .mockImplementation((query: string) => ({
      addEventListener: vi.fn<() => void>(),
      addListener: vi.fn<() => void>(),
      dispatchEvent: vi.fn<() => boolean>(),
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: vi.fn<() => void>(),
      removeListener: vi.fn<() => void>(),
    })),
  writable: true,
});

vi.stubGlobal(
  "ResizeObserver",
  vi.fn<() => ResizeObserver>(() => ({
    disconnect: vi.fn<() => void>(),
    observe: vi.fn<() => void>(),
    unobserve: vi.fn<() => void>(),
  }))
);

vi.stubGlobal(
  "IntersectionObserver",
  vi.fn<() => IntersectionObserver>(() => ({
    disconnect: vi.fn<() => void>(),
    observe: vi.fn<() => void>(),
    root: null,
    rootMargin: "",
    scrollMargin: "",
    takeRecords: vi.fn<() => IntersectionObserverEntry[]>(() => []),
    thresholds: [],
    unobserve: vi.fn<() => void>(),
  }))
);
