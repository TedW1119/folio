import { NavBar } from '../components/NavBar';
import type { ScreenProps } from './types';

export function SettingsScreen(_props: ScreenProps) {
  return <div className="screen"><NavBar title="Settings" /></div>;
}
