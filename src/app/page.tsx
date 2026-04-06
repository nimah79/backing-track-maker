import { ChordChartClient } from "@/components/chord-chart-client";
import { I18nProvider } from "@/i18n/context";

export default function Home() {
  return (
    <I18nProvider>
      <ChordChartClient />
    </I18nProvider>
  );
}
