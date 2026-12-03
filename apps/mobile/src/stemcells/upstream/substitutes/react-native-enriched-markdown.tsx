// Replaces `react-native-enriched-markdown` for upstream's importers (`substitutes.cjs`): a closed
// fence that reads draws as its view: `chart` (`chart/ChartBlock.tsx`), `setting`, `plan`; any
// other block is asked of upstream's own renderer, so it draws as before. Its pictures keep a
// reply's still frame (`chat/StillImage.tsx`).
import { useMemo } from "react";
import {
  EnrichedMarkdownText as PackageMarkdownText,
  type MarkdownCodeBlock,
} from "react-native-enriched-markdown";

import { parseChart } from "../../../../../../stemcells/chart/parse.ts";
import { PLAN_FENCE, planIdOfFence } from "../../../../../../stemcells/orchestrator/wire.ts";
import { readSettingFence } from "../../../../../../stemcells/settings/fence.ts";
import { PlanFence } from "../../aski/plan/PlanFence";
import { ChartBlock, type ChartInk } from "../../chart/ChartBlock";
import { inReplyFrame } from "../../chat/StillImage";
import { SettingBlock } from "../../settings/SettingBlock";

export * from "react-native-enriched-markdown";

const colour = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);

export const EnrichedMarkdownText: typeof PackageMarkdownText = (props) => {
  const { paragraph, strong, blockquote, thematicBreak } = props.markdownStyle ?? {};
  const color = colour(paragraph?.color, "#888888");
  const strongColor = colour(strong?.color, color);
  const muted = colour(blockquote?.color, color);
  const rule = colour(thematicBreak?.color, muted);
  const fontFamily = paragraph?.fontFamily;
  const strongFamily = strong?.fontFamily ?? fontFamily;
  const fontSize = paragraph?.fontSize ?? 16;
  const given = props.renderers;
  const upstreamCode = given?.code;
  // The package keeps a block's element while its renderer is the same function.
  const code = useMemo(() => {
    const ink: ChartInk = {
      color,
      strong: strongColor,
      muted,
      rule,
      fontFamily,
      strongFamily,
      fontSize,
    };
    return (block: MarkdownCodeBlock) => {
      const chart = block.isComplete && block.language === "chart" ? parseChart(block.code) : null;
      if (chart !== null) return <ChartBlock chart={chart} ink={ink} />;
      const plan =
        block.isComplete && block.language === PLAN_FENCE ? planIdOfFence(block.code) : null;
      if (plan !== null) return <PlanFence id={plan} />;
      const setting =
        block.isComplete && block.language === "setting" ? readSettingFence(block.code) : null;
      return setting === null ? upstreamCode?.(block) : <SettingBlock lines={setting} ink={ink} />;
    };
  }, [upstreamCode, color, strongColor, muted, rule, fontFamily, strongFamily, fontSize]);
  const upstreamImage = given?.image;
  const image = useMemo(
    () => (upstreamImage === undefined ? undefined : inReplyFrame(upstreamImage)),
    [upstreamImage],
  );
  const renderers = useMemo(() => ({ ...given, code, image }), [given, code, image]);
  // A view with no renderers (upstream's own math block) stays as the package draws it.
  return given === undefined ? (
    <PackageMarkdownText {...props} />
  ) : (
    <PackageMarkdownText {...props} renderers={renderers} />
  );
};

export default EnrichedMarkdownText;
