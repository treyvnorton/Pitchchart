import { useLocalSearchParams } from 'expo-router';

import { BullpenScreen } from '@/features/bullpen/BullpenScreen';

/** Chart a bullpen session: pitch type plus ball or strike, with live strike %. */
export default function BullpenRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BullpenScreen bullpenId={id} />;
}
