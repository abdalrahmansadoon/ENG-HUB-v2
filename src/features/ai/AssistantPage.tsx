import { aiConfigured } from '../../lib/ai';
import { Empty, PageHead } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { AskAiPanel } from './AskAi';

/** المساعد العام: أسئلة عن المنهج دون صفحة بعينها. */
export default function AssistantPage() {
  const { t } = usePrefs();
  return (
    <>
      <PageHead title={t('aiAssistant')} />
      {aiConfigured ? <AskAiPanel autoFocus /> : <Empty title={t('aiUnavailable')} />}
    </>
  );
}
