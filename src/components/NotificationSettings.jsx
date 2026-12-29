import { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { storageScope } from '@/offline/sessionStore';
import { Bell, Mail } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useCurrentUser, useFamilyMembers, useRefreshFamily } from '@/hooks/useFamilyData';
import { fampocket } from '@/api/famPocketClient';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingRow from '@/components/settings/SettingRow';

export default function NotificationSettings() {
  const { data: user } = useCurrentUser();
  const { data: members = [] } = useFamilyMembers(user?.family_group_id);
  const refresh = useRefreshFamily();

  const myMembership = members.find((m) => m.user_id === user?.id);
  const [inapp, setInapp] = useState(true);
  const [email, setEmail] = useState(true);
  const [device, setDevice] = useState(() => Capacitor.isNativePlatform() && localStorage.getItem('fp_alerts_' + storageScope()) === 'yes');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    if (myMembership) {
      setInapp(myMembership.notif_inapp !== false);
      setEmail(myMembership.notif_email !== false);
    }
  }, [myMembership?.id, myMembership?.notif_inapp, myMembership?.notif_email]);

  async function toggle(field, value) {
    if (!myMembership) return;
    setFeedback('Saving preference…');
    setSaving(field);
    try {
      await fampocket.entities.FamilyMember.update(myMembership.id, { [field]: value });
      setFeedback('Preference saved');
      refresh();
    } catch (_e) {
      setFeedback('Could not save. Previous setting restored.');
      if (field === 'notif_inapp') setInapp(!value);
      if (field === 'notif_email') setEmail(!value);
    } finally {
      setSaving(null);
    }
  }

  return (
    <SettingsSection title="Notifications" description="When family activity happens">
      <SettingRow
        icon={Bell}
        title="In-app"
        description="Bell notifications inside FamPocket"
        action={
          <Switch
            aria-label="In-app notifications" checked={inapp}
            disabled={saving === 'notif_inapp' || !myMembership}
            onCheckedChange={(v) => { setInapp(v); toggle('notif_inapp', v); }}
          />
        }
      />
      {Capacitor.isNativePlatform() && <SettingRow icon={Bell} title="Device alerts" description="Show a private alert when sync finds a new notification."
        action={<Switch aria-label="Device alerts" checked={device} onCheckedChange={async value => {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          if (value && (await LocalNotifications.requestPermissions()).display !== 'granted') {
            alert('Allow notifications in Android settings to enable device alerts.');
            return;
          }
          localStorage.setItem('fp_alerts_' + storageScope(), value ? 'yes' : 'no');
          setDevice(value);
        }} />} />}
      <SettingRow
        icon={Mail}
        title="Email"
        description="Email delivery is not configured for this installation."
        action={
          <Switch
            aria-label="Email notifications" checked={email}
            disabled
            onCheckedChange={(v) => { setEmail(v); toggle('notif_email', v); }}
          />
        }
      />
      <p role="status" className="px-3 text-xs text-muted-foreground empty:hidden">{feedback}</p>
    </SettingsSection>
  );
}