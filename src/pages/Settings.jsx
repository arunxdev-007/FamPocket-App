import { UpdateSettings } from '@/components/AppUpdate';
import {Quality,Picker} from '../Liquid'
import {UserRound,KeyRound,ChartPie,Tags,Palette,Accessibility,Bell,Coins,Database,Info,ShieldAlert,Users} from 'lucide-react'
import {Link} from 'react-router-dom'
import { useState, useEffect } from 'react';
import { Plus, Trash2, Download, FileText, Check, User, Wallet, ChevronRight, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SkeletonPage } from '@/components/Skeleton';
import { fampocket } from '@/api/famPocketClient';
import { getDisplayName } from '@/lib/displayName';
import {
  useCurrentUser, useFamilyGroup, useFamilyMembers, useCategories, useExpenses, useRefreshFamily, useCategoryBudgets,
} from '@/hooks/useFamilyData';
import CategoryBudgetsSettings from '@/components/budgets/CategoryBudgetsSettings';
import { effectiveLimit } from '@/lib/categoryBudget';
import { getCategoryIcon, ALL_ICONS } from '@/lib/categoryIcons';
import { formatCurrency, currentMonthKey } from '@/lib/format';
import { exportExpensesCsv } from '@/lib/exportExpensesCsv';
import ThemeToggle from '@/components/ThemeToggle';
import LogoutDialog from '@/components/LogoutDialog';
import DeleteHistoryDialog from '@/components/DeleteHistoryDialog';
import DeleteAccountDialog from '@/components/DeleteAccountDialog';
import NotificationSettings from '@/components/NotificationSettings';
import PageHeader from '@/components/ui-kit/PageHeader';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingRow from '@/components/settings/SettingRow';

const CURRENCIES = [
  { c: 'INR', s: '₹' },
  { c: 'USD', s: '$' },
  { c: 'EUR', s: '€' },
  { c: 'GBP', s: '£' },
];

export default function Settings() {
  const { data: user } = useCurrentUser();
  const { data: group, isLoading } = useFamilyGroup(user?.family_group_id);
  const { data: members = [] } = useFamilyMembers(user?.family_group_id);
  const { data: categories = [] } = useCategories(user?.family_group_id);
  const { data: expenses = [] } = useExpenses(user?.family_group_id);
  const { data: budgets = [] } = useCategoryBudgets(user?.family_group_id);
  const refresh = useRefreshFamily();

  const [budget, setBudget] = useState('');
  const [budgetSaved, setBudgetSaved] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [nameSaved, setNameSaved] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  useEffect(() => {
    setDisplayName(getDisplayName(user));
  }, [user?.id, user?.display_name, user?.full_name]);
  const [newCat, setNewCat] = useState({ name: '', icon: 'Package', color: '#64748b', budget_limit: '' });
  const [showAddCat, setShowAddCat] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const symbol = group?.currency_symbol || '₹';
  // Derive admin status from the FamilyMember membership record by matching the
  // authenticated user's actual id — not from user.family_role or any name/email.
  const myMembership = members.find((m) => m.user_id === user?.id);
  const isAdmin = myMembership?.role === 'admin';

  async function saveBudget() {
    try {
      await fampocket.entities.FamilyGroup.update(group.id, { monthly_budget: parseFloat(budget) || 0 });
      refresh();
      setBudgetSaved(true);
      setTimeout(() => setBudgetSaved(false), 2000);
    } catch (err) {
      alert(err?.message || 'Could not save budget');
    }
  }

  async function saveDisplayName() {
    const trimmed = displayName.trim();
    if (!trimmed) {
      alert('Display name cannot be empty');
      return;
    }
    if (trimmed.length > 50) {
      alert('Display name must be 50 characters or fewer');
      return;
    }
    try {
      // Source of truth: persist on the authenticated user (by id, not name).
      await fampocket.auth.updateMe({ display_name: trimmed });
      // Sync to this user's own family member record so the name shows in all
      // shared family views (member lists, compare, expense creator, charts).
      const me = members.find((m) => m.user_id === user?.id);
      if (me) {
        await fampocket.entities.FamilyMember.update(me.id, { user_name: trimmed });
      }
      refresh();
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2000);
    } catch (err) {
      alert(err?.message || 'Could not save display name');
    }
  }

  async function changePassword() {
    setPasswordMessage('');
    if (!passwords.current) {
      setPasswordMessage('Enter your current password.');
      return;
    }
    if (passwords.next.length < 8) {
      setPasswordMessage('New password must be at least 8 characters.');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordMessage('New passwords do not match.');
      return;
    }
    setPasswordSaving(true);
    try {
      await fampocket.auth.changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '', confirm: '' });
      setPasswordMessage('Password changed.');
    } catch (err) {
      setPasswordMessage(err?.message || 'Could not change password.');
    } finally {
      setPasswordSaving(false);
    }
  }

  async function changeCurrency(c, s) {
    try {
      await fampocket.entities.FamilyGroup.update(group.id, { currency: c, currency_symbol: s });
      refresh();
    } catch (err) {
      alert(err?.message || 'Could not change currency');
    }
  }

  async function addCategory() {
    if (!newCat.name.trim()) return;
    try {
      await fampocket.entities.Category.create({
        family_group_id: group.id,
        name: newCat.name.trim(),
        icon: newCat.icon,
        color: newCat.color,
        budget_limit: parseFloat(newCat.budget_limit) || 0,
        is_default: false,
      });
      refresh();
      setNewCat({ name: '', icon: 'Package', color: '#64748b', budget_limit: '' });
      setShowAddCat(false);
    } catch (err) {
      alert(err?.message || 'Could not add category');
    }
  }

  async function deleteCategory(cat) {
    const used = expenses.some((e) => e.category_id === cat.id);
    if (used) {
      alert('This category has expenses linked to it. Remove those first.');
      return;
    }
    if (!confirm(`Delete "${cat.name}"?`)) return;
    try {
      await fampocket.entities.Category.delete(cat.id);
      refresh();
    } catch (err) {
      alert(err?.message || 'Could not delete');
    }
  }

  function exportCSV() {
    exportExpensesCsv({ expenses, members, categories, group, monthLabel: 'all' }).catch(() => setPdfError('Could not share CSV.'));
  }

  async function exportPDF() {
    if (pdfLoading || expenses.length === 0) return;
    setPdfError('');
    setPdfLoading(true);
    try {
      const { exportFullReportPdf } = await import('@/lib/exportFullReportPdf');
      await exportFullReportPdf({ expenses, categories, members, group });
    } catch (err) {
      setPdfError(err?.message || 'Could not generate PDF. Please try again.');
    } finally {
      setPdfLoading(false);
    }
  }

  const [query,searchSettings]=useState('')
  const [visible,reveal]=useState(false)
  const links = {Appearance:'appearance',Budget:'budget','Category budgets':'category-budgets','About FamPocket':'updates'}
  const [section,select]=useState(()=>Object.keys(links).find(name=>links[name]===window.location.hash.slice(1)) || '')
  useEffect(()=>{
    const id=links[section]
    if(isLoading || !id || window.location.hash!=='#'+id) return
    const frame=requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  },[isLoading,section])
  const options=[['Appearance',Palette,'theme glass liquid ocean rose sunset forest amethyst titanium obsidian midnight mint custom accent colour light dark'],['Motion & accessibility',Accessibility,'battery reduced animation glass'],['Profile',UserRound,'name account'],['Security',KeyRound,'password'],['Family management',Users,'invite members'],['Budget',ChartPie,'monthly target'],['Category budgets',ChartPie,'limits'],['Categories',Tags,'add remove'],['Notifications',Bell,'alerts'],['Currency',Coins,'money'],['Data',Database,'export download logout history'],['About FamPocket',Info,'sync offline beta update stable version android check'],['Danger zone',ShieldAlert,'delete account']].filter(([key,icon,tags])=>!(key==='Security'&&import.meta.env.VITE_GOOGLE_ONLY==='true')&&[key,tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()))


  if (isLoading) return <SkeletonPage />;

  return (
    <div className="space-y-6 pb-4">
      <PageHeader eyebrow={group?.name} title="Settings" />

      <input className="settingSearch" aria-label="Search settings" placeholder="Search settings" value={query} onChange={e=>searchSettings(e.target.value)}/>
      <div className="sections">
        {!options.length&&<p role="status">No matching settings</p>}
        {options.map(([key,Icon])=>key==='Family management'?<Link key={key} to="/family"><Icon size={18}/>{key}<ChevronRight size={17}/></Link>:
        <div key={key} id={links[key]} data-group={["Profile","Budget","Notifications","Danger zone"].includes(key)} data-danger={key==='Danger zone'}>
          <button aria-expanded={section===key} type="button" onClick={e=>{select(section===key?'':key);if(key!=='Security')reveal(false);const el=e.currentTarget;requestAnimationFrame(()=>el.scrollIntoView({block:'nearest'}))}}><Icon size={18}/>{key}<ChevronRight size={17}/></button>
          {section===key&&<div className="fold panel">
            {key==='Motion & accessibility'&&<Quality/>}
      {/* Profile */}
      {key==='Profile'&&(<SettingsSection title="Profile">
        <div className="flex items-center gap-3 border-b border-border/40 px-2 py-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-primary/10 text-[15px] font-semibold text-primary">
            {(displayName || '?')[0]?.toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-semibold">{displayName || 'You'}</p>
            <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
          </div>
          <span className="shrink-0 rounded-full bg-muted px-2 py-[3px] text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {myMembership?.role || 'member'}
          </span>
        </div>

        <SettingRow
          icon={User}
          title="Display name"
          description="Shown to your family across FamPocket. Doesn't change your Google name."
        >
          <div className="flex gap-2">
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={user?.full_name || 'Your name'}
              maxLength={50}
              className="min-w-0 flex-1"
            />
            <Button onClick={saveDisplayName} className="shrink-0">
              {nameSaved ? <Check className="h-4 w-4" /> : 'Save'}
            </Button>
          </div>
          {nameSaved && <p className="mt-2 text-[11px] text-emerald-400">Display name saved.</p>}
        </SettingRow>
      </SettingsSection>)}

      {/* Password */}
      {import.meta.env.VITE_GOOGLE_ONLY !== "true" && key==='Security'&&(<SettingsSection title="Security">
        <SettingRow
          icon={Lock}
          title="Change password"
          description="Update the password used for email login"
        >
          <div className="space-y-2">
            <Input
              type={visible?"text":"password"}
              autoComplete="current-password"
              value={passwords.current}
              onChange={(e) => setPasswords((value) => ({ ...value, current: e.target.value }))}
              placeholder="Current password"
            />
            <Input
              type={visible?"text":"password"}
              autoComplete="new-password"
              value={passwords.next}
              onChange={(e) => setPasswords((value) => ({ ...value, next: e.target.value }))}
              placeholder="New password"
            />
            <Input
              type={visible?"text":"password"}
              autoComplete="new-password"
              value={passwords.confirm}
              onChange={(e) => setPasswords((value) => ({ ...value, confirm: e.target.value }))}
              placeholder="Confirm new password"
            />
            <div className="flex items-center gap-2">
              <button type="button" className="px-2 text-sm text-primary" aria-pressed={visible} onClick={()=>reveal(!visible)}>{visible?'Hide':'Show'} passwords</button>
              <Button onClick={changePassword} disabled={passwordSaving}>
                {passwordSaving ? 'Saving...' : 'Change password'}
              </Button>
              {passwordMessage && (
                <p className={`text-[11px] ${passwordMessage === 'Password changed.' ? 'text-emerald-400' : 'text-destructive'}`}>
                  {passwordMessage}
                </p>
              )}
            </div>
          </div>
        </SettingRow>
      </SettingsSection>)}

      {/* Budget */}
      {key==='Budget'&&(<SettingsSection title="Budget" description="The family's monthly spending target">
        <SettingRow
          icon={Wallet}
          title="Monthly family budget"
          description={isAdmin ? 'Used for the progress ring on Home.' : 'Only family admins can change this.'}
        >
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[12.5px] text-muted-foreground">{symbol}</span>
              <Input
                type="number"
                inputMode="decimal"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder={group?.monthly_budget?.toString() || '0'}
                className="pl-7"
                disabled={!isAdmin}
              />
            </div>
            <Button onClick={saveBudget} disabled={!isAdmin} className="shrink-0">
              {budgetSaved ? <Check className="h-4 w-4" /> : 'Save'}
            </Button>
          </div>
        </SettingRow>
      </SettingsSection>)}

      {/* Per-category monthly budgets */}
      {key==='Category budgets'&&<CategoryBudgetsSettings
        familyGroupId={group?.id}
        categories={categories}
        budgets={budgets}
        expenses={expenses}
        symbol={symbol}
        isAdmin={isAdmin}
      />}

      {/* Categories */}
      {key==='Categories'&&(<SettingsSection
        title="Categories"
        action={
          isAdmin ? (
            <Button variant="outline" size="sm" onClick={() => setShowAddCat((v) => !v)}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          ) : undefined
        }
      >
        {showAddCat && (
          <div className="space-y-3 border-b border-border/40 p-2.5">
            <Input
              value={newCat.name}
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              placeholder="Category name"
            />
            <div>
              <Label className="mb-1.5 text-[11px] text-muted-foreground">Icon</Label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_ICONS.map((name) => {
                  const Icon = getCategoryIcon(name);
                  const active = newCat.icon === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setNewCat({ ...newCat, icon: name })}
                      className={`press flex h-8 w-8 items-center justify-center rounded-lg border transition-all ${
                        active ? 'border-primary/70 bg-primary/10 text-primary' : 'border-border/70 text-muted-foreground'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Label className="text-[11px] text-muted-foreground">Colour</Label>
              <input
                type="color"
                value={newCat.color}
                onChange={(e) => setNewCat({ ...newCat, color: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded-md border border-border/70 bg-transparent"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={addCategory} className="flex-1">Add category</Button>
              <Button variant="outline" onClick={() => setShowAddCat(false)}>Cancel</Button>
            </div>
          </div>
        )}

        <div className="py-0.5">
          {categories.map((cat) => {
            const Icon = getCategoryIcon(cat.icon);
            const limit = effectiveLimit(budgets, cat, currentMonthKey());
            return (
              <div key={cat.id} className="flex items-center gap-3 border-b border-border/40 px-2 py-2.5 last:border-0">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset ring-white/[0.04]"
                  style={{ backgroundColor: `${cat.color}1f` }}
                >
                  <Icon className="h-4 w-4" style={{ color: cat.color }} strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">{cat.name}</p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {limit > 0 ? `${formatCurrency(limit, symbol)} / month` : 'No budget set'}
                  </p>
                </div>
                {isAdmin && !cat.is_default && (
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat)}
                    aria-label={`Delete ${cat.name}`}
                    className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground/60 hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </SettingsSection>)}

      {/* Appearance */}
      {key==='Appearance'&&(<SettingsSection title="Appearance">
        <div className="space-y-4 p-2.5">
          <ThemeToggle />
          <div className="border-t border-border/60 pt-4">
            <Picker />
          </div>
        </div>
      </SettingsSection>)}

      {/* Notifications */}
      {key==='Notifications'&&<NotificationSettings />}

      {/* Currency */}
      {key==='Currency'&&(<SettingsSection title="Currency" description={isAdmin ? undefined : 'Only family admins can change this'}>
        <div className="grid grid-cols-4 gap-2 p-2.5">
          {CURRENCIES.map((cur) => {
            const active = group?.currency === cur.c;
            return (
              <button
                key={cur.c}
                onClick={() => isAdmin && changeCurrency(cur.c, cur.s)}
                disabled={!isAdmin}
                aria-pressed={active}
                className={`press flex flex-col items-center gap-1 rounded-xl border py-2.5 transition-all duration-200 ${
                  active
                    ? 'border-primary/60 bg-primary/10 text-primary'
                    : 'border-border/70 text-muted-foreground hover:bg-muted'
                } ${!isAdmin ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                <span className="text-[15px] font-semibold leading-none">{cur.s}</span>
                <span className="text-[10px] font-medium uppercase tracking-wide">{cur.c}</span>
              </button>
            );
          })}
        </div>
      </SettingsSection>)}

      {/* Data */}
      {key==='Data'&&(<SettingsSection title="Data">
        <SettingRow
          icon={Download}
          title="Export CSV"
          description="Every expense as a spreadsheet"
          action={
            <Button variant="ghost" size="sm" onClick={exportCSV} className="gap-1">
              Export <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <SettingRow
          icon={FileText}
          title="Export PDF"
          description="A full formatted report"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={exportPDF}
              disabled={pdfLoading || expenses.length === 0}
              className="gap-1"
            >
              {pdfLoading ? 'Working…' : 'Export'} <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
        {pdfError && <p className="px-3 pb-2 text-[11px] text-destructive">{pdfError}</p>}
        {expenses.length === 0 && (
          <p className="px-3 pb-2 text-[11px] text-muted-foreground">No expense data available to export.</p>
        )}
        <DeleteHistoryDialog />
        <LogoutDialog />
      </SettingsSection>)}

      {key==='About FamPocket'&&(<SettingsSection title="About FamPocket" description="Family expense tracker · Android and web">
        <UpdateSettings />
        <p className="px-3 pb-3 text-sm text-muted-foreground">
          Family members can see shared records. Offline changes stay on this device until they sync. The assistant uses local calculations. Exported files may contain private financial details.
        </p>
      </SettingsSection>)}
      {user?.id && key==='Danger zone'&&(<SettingsSection title="Danger zone" className="border-destructive/25">
          <DeleteAccountDialog />
        </SettingsSection>)}

          </div>}
        </div>)}
      </div>
      {!isAdmin && (
        <p className="px-1 text-center text-[11px] text-muted-foreground">
          Only family admins can edit the budget, categories and currency.
        </p>
      )}
    </div>
  );
}