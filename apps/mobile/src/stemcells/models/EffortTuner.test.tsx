import { act, type ReactNode, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

type Children = { children?: ReactNode };
interface Adjustable {
  readonly accessibilityValue?: { readonly text: string };
  readonly accessibilityState?: { readonly disabled?: boolean };
  readonly onAccessibilityAction: (event: {
    nativeEvent: { actionName: "increment" | "decrement" };
  }) => void;
}

// VoiceOver's adjustable element, as React Native hands it its swipes.
let adjustable: Adjustable | null = null;
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  View: (props: Children & { accessibilityRole?: string }) => {
    if (props.accessibilityRole === "adjustable") adjustable = props as unknown as Adjustable;
    return <div>{props.children}</div>;
  },
}));
const chain = (): unknown =>
  new Proxy(() => {}, { get: () => () => chain(), apply: () => chain() });
vi.mock("react-native-gesture-handler", () => ({
  Gesture: { Race: () => ({}), Pan: chain, Tap: chain },
  GestureDetector: ({ children }: Children) => children,
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: () => null },
  runOnJS: (fn: unknown) => fn,
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: unknown) => ({ value, set: () => {} }),
  withSpring: (value: number) => value,
  withTiming: (value: number) => value,
}));
vi.mock("react-native-svg", () => ({
  default: () => null,
  Defs: () => null,
  LinearGradient: () => null,
  Rect: () => null,
  Stop: () => null,
}));
const ticks = vi.fn(async () => {});
vi.mock("expo-haptics", () => ({
  selectionAsync: ticks,
  impactAsync: async () => {},
  ImpactFeedbackStyle: { Soft: "soft" },
}));
vi.mock("../upstream/modelPick", () => ({
  AppText: ({ children }: Children) => <span>{children}</span>,
  segmentedControlColors: () => ({ trackColor: "#eee", selectedColor: "#fff" }),
  useControlTheme: () => ({ colors: {}, colorScheme: "light", themeId: "default" }),
}));

const { EffortTuner } = await import("./EffortTuner");

const LEVELS = ["Low", "Medium", "High", "XHigh", "Max"].map((label) => ({
  id: label.toLowerCase(),
  label,
}));

function Tuner(props: { initial: string | null; locked?: boolean; changes: string[] }) {
  const [value, setValue] = useState(props.initial);
  return (
    <EffortTuner
      label="Effort"
      levels={LEVELS}
      value={value}
      locked={props.locked === true}
      onChange={(id) => {
        props.changes.push(id);
        setValue(id);
      }}
    />
  );
}

const swipe = (actionName: "increment" | "decrement") =>
  act(() => adjustable!.onAccessibilityAction({ nativeEvent: { actionName } }));

it("steps one level per swipe, ticking each, from none to the first and no further than the ends", async () => {
  const changes: string[] = [];
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Tuner initial={null} changes={changes} />));
  expect(adjustable?.accessibilityValue).toBeUndefined();

  await swipe("increment");
  expect(adjustable?.accessibilityValue?.text).toBe("Low");
  await swipe("decrement");
  for (const _ of LEVELS) await swipe("increment");
  expect(adjustable?.accessibilityValue?.text).toBe("Max");
  expect(changes).toEqual(["low", "medium", "high", "xhigh", "max"]);
  expect(ticks).toHaveBeenCalledTimes(5);
  act(() => root.unmount());
});

it("holds still while Ultrathink in the message sets the effort", async () => {
  const changes: string[] = [];
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Tuner initial="high" locked changes={changes} />));
  expect(adjustable?.accessibilityState?.disabled).toBe(true);
  await swipe("increment");
  expect(changes).toEqual([]);
  act(() => root.unmount());
});
