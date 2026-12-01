import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link2, Pencil, ShieldCheck, Unlink2, UserRound } from 'lucide-react';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { GlassSwitch } from '../ui/GlassSwitch';
import { GlassTextInput } from '../ui/GlassTextInput';
import { useI18n } from '../../i18n/I18nProvider';
import { usePeopleAccessCopy, type PeopleAccessCopyKey } from '../../i18n/peopleAccessCopy';
import { useAccessControl, useCan } from '../../security/AccessControlProvider';
import {
  ASSIGNABLE_ROLES,
  AccessAdminError,
  PERSONAL_GRANTS,
  ROLES_WITH_PERSONAL_GRANTS,
  listAccounts,
  removeAssignment,
  resetAccessPolicy,
  setAssignment,
  type AccessAdminCallApi,
  type AccountsList,
  type AssignableRole,
  type ManagedAccount,
  type PersonalGrant,
} from '../../services/accessAdminClient';
import { findPersonNamed, rankLinkCandidates } from '../../services/personAccountLinks';
import { PersonPictureChooser, type PictureChoice } from './PersonPictureChooser';
import { normalizeHouseMembers, type PersonAccountLinking, type ProfileHouseMember } from './settingsHouseAccessModel';

/*
 * Impostazioni › Persone e accessi (impostazioni.html, "access"): the people of Home Assistant with their
 * role, the accounts without a person, and what each role can do. A person opens one sheet with the
 * person, the account linked to it and its role; linking, naming and choosing the role are steps of that
 * same sheet. The roles are those of the Domus Core (accessAdminClient), saved at once with the revision
 * in use; only an administrator (access.manage) changes them, everyone else reads.
 */

const ROLE_KEYS: Record<ManagedAccount['role'], PeopleAccessCopyKey> = {
  admin: 'roleAdmin',
  resident: 'roleResident',
  member: 'roleMember',
  restricted: 'roleRestricted',
  wall_panel: 'roleWallPanel',
  locked: 'roleLocked',
};
const ROLE_DESCRIPTION_KEYS: Record<AssignableRole, PeopleAccessCopyKey> = {
  admin: 'roleAdminDescription',
  resident: 'roleResidentDescription',
  member: 'roleMemberDescription',
  restricted: 'roleRestrictedDescription',
  wall_panel: 'roleWallPanelDescription',
};
const GRANT_KEYS: Record<PersonalGrant, [PeopleAccessCopyKey, PeopleAccessCopyKey]> = {
  'access.control': ['grantAccess', 'grantAccessDescription'],
  'security.control': ['grantSecurity', 'grantSecurityDescription'],
};
const TRUSTED_STATES = new Set(['absent', 'ready']);

/** The role of an account with no assignment (custom_components/domusos/access/models.py default_role). */
export const defaultRoleOf = (account: Pick<ManagedAccount, 'isAdmin'>): AssignableRole => (account.isAdmin ? 'admin' : 'member');

const errorKey = (error: unknown): PeopleAccessCopyKey => {
  const code = error instanceof AccessAdminError ? error.code : 'network';
  if (code === 'revision_conflict') return 'conflict';
  if (code === 'account_not_manageable') return 'notManageable';
  if (code === 'unknown_account') return 'unknownAccount';
  if (code === 'role_requires_ha_admin') return 'roleRequiresHaAdmin';
  if (code === 'access_denied' || code === 'unauthorized') return 'denied';
  if (code === 'access_store_untrusted') return 'lockedTitle';
  if (code === 'unsupported') return 'unsupported';
  return 'saveError';
};

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?';

function PersonAvatar({ member }: { member: ProfileHouseMember }) {
  const [failed, setFailed] = useState(false);
  if (member.avatarUrl && !failed) {
    return <img src={member.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" onError={() => setFailed(true)} />;
  }
  return member.personEntityId ? (
    <span className="text-[13px] font-semibold">{initialsOf(member.name)}</span>
  ) : (
    <UserRound size={17} strokeWidth={2} />
  );
}

type Sheet =
  | { kind: 'member'; id: string; step: 'main' | 'link' | 'name' | 'unlink' | 'create' }
  | { kind: 'add' }
  | { kind: 'roles' };

export type SettingsPeoplePageProps = {
  houseMembers: readonly ProfileHouseMember[];
  /** Present only for administrators on a bridge that supports it. */
  personLinking?: PersonAccountLinking;
  /** The Home Assistant connection, for the roles (access.manage only). */
  onCallApi?: AccessAdminCallApi;
};

export function SettingsPeoplePage({ houseMembers, personLinking, onCallApi }: SettingsPeoplePageProps) {
  const { t } = useI18n();
  const copy = usePeopleAccessCopy();
  const access = useAccessControl();
  const canManageAccess = useCan('access.manage');
  const members = useMemo(() => normalizeHouseMembers(houseMembers), [houseMembers]);
  const people = members.filter((member) => member.personEntityId);
  const accountsOnly = members.filter((member) => !member.personEntityId && member.userId);

  const [list, setList] = useState<AccountsList | null>(null);
  const [listStatus, setListStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [linkChoice, setLinkChoice] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPicture, setDraftPicture] = useState<PictureChoice>(undefined);
  const [draftAccount, setDraftAccount] = useState('');
  const [resetAsked, setResetAsked] = useState(false);

  const canReadRoles = canManageAccess && Boolean(onCallApi);
  const load = useCallback(async () => {
    if (!onCallApi || !canManageAccess) return null;
    setListStatus('loading');
    try {
      const fresh = await listAccounts(onCallApi);
      setList(fresh);
      setListStatus('ready');
      return fresh;
    } catch {
      setListStatus('error');
      return null;
    }
  }, [canManageAccess, onCallApi]);
  useEffect(() => {
    void load();
  }, [load]);

  const trusted = list ? TRUSTED_STATES.has(list.state) : true;
  const accountOf = (member: ProfileHouseMember) => (member.userId ? list?.accounts.find((account) => account.userId === member.userId) ?? null : null);
  const roleLine = (member: ProfileHouseMember) => {
    const account = accountOf(member);
    // An Administrator role kept from before, on an account that is not a Home Assistant administrator.
    if (account && account.role === 'admin' && !account.isAdmin) return `${copy(ROLE_KEYS.admin)} · ${copy('legacyBadge')}`;
    if (account) return copy(ROLE_KEYS[account.role]);
    if (member.personEntityId && member.hasAccount === false) return t('settings.access.noSignIn');
    return member.roleLabel?.trim() || undefined;
  };
  const member = sheet?.kind === 'member' ? members.find((entry) => entry.id === sheet.id) ?? null : null;
  const account = member ? accountOf(member) : null;
  const canEditPerson = (entry: ProfileHouseMember) => Boolean(personLinking && entry.personEntityId && entry.personEditable !== false);

  const openMember = (entry: ProfileHouseMember) => {
    setNotice(null);
    setResetAsked(false);
    setSheet({ kind: 'member', id: entry.id, step: 'main' });
  };
  const goTo = (step: Extract<Sheet, { kind: 'member' }>['step']) => {
    if (sheet?.kind !== 'member' || !member) return;
    setNotice(null);
    // A person with the same name as the account is suggested first, never linked by itself.
    const suggested = step === 'link' && !member.personEntityId ? rankLinkCandidates(member.name, members).find((candidate) => candidate.sameName) : undefined;
    setLinkChoice(suggested?.member.personEntityId ?? null);
    setDraftName(member.name);
    setDraftPicture(undefined);
    setSheet({ ...sheet, step });
  };
  const close = () => {
    if (busy) return;
    setSheet(null);
    setNotice(null);
    setResetAsked(false);
  };

  /** Home Assistant changes (link, name, create): the sheet goes back to the person, with the result. */
  const runLink = async (key: string, change: () => Promise<void>, done: string, after: Sheet | null) => {
    setBusy(key);
    setNotice(null);
    try {
      await change();
      setSheet(after);
      setNotice({ tone: 'info', text: done });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error && error.message ? error.message : t('settings.access.link.failed') });
    } finally {
      setBusy(null);
    }
  };

  /** Role and grants of an account, at once and with the revision in use. The default role is no assignment. */
  const saveAssignment = async (key: string, target: ManagedAccount, role: AssignableRole, grants: PersonalGrant[]) => {
    if (!onCallApi || !list || busy) return;
    setBusy(key);
    setNotice(null);
    const keepsGrants = !ROLES_WITH_PERSONAL_GRANTS.includes(role);
    const nextGrants = keepsGrants ? [...grants].sort() : [];
    try {
      const saved = role === defaultRoleOf(target) && nextGrants.length === 0
        ? await removeAssignment(onCallApi, target.userId, list.revision)
        : await setAssignment(onCallApi, target.userId, role, nextGrants, list.revision);
      setList((current) => current
        ? { ...saved, accounts: saved.account ? current.accounts.map((entry) => (entry.userId === saved.account!.userId ? saved.account! : entry)) : current.accounts }
        : current);
      if (target.userId === access.profile?.userId) access.refresh();
    } catch (error) {
      const key2 = errorKey(error);
      setNotice({ tone: 'error', text: copy(key2) });
      if (key2 === 'conflict') void load();
    } finally {
      setBusy(null);
    }
  };

  const resetPolicy = async () => {
    if (!onCallApi || busy) return;
    setBusy('reset');
    setNotice(null);
    try {
      await resetAccessPolicy(onCallApi);
      access.refresh();
      await load();
      setResetAsked(false);
      setNotice({ tone: 'info', text: copy('resetDone') });
    } catch {
      setNotice({ tone: 'error', text: copy('resetError') });
    } finally {
      setBusy(null);
    }
  };

  const noticeLine = notice ? (
    <p role={notice.tone === 'error' ? 'alert' : 'status'} className={`glass-list-footer ${notice.tone === 'error' ? '!text-[color:var(--ui-danger)]' : ''}`}>{notice.text}</p>
  ) : null;

  const memberRow = (entry: ProfileHouseMember) => (
    <GlassListRow
      key={entry.id}
      title={entry.name}
      note={entry.isCurrent ? [roleLine(entry), t('settings.access.currentAccount')].filter(Boolean).join(' · ') : roleLine(entry)}
      icon={<PersonAvatar member={entry} />}
      opens
      onPress={() => openMember(entry)}
    />
  );

  // ---- the sheet of a person or of an account ---------------------------------------------------------
  const roleRows = (target: ManagedAccount) => {
    const role: AssignableRole | null = target.role === 'locked' ? null : target.role;
    const fallback = defaultRoleOf(target);
    const editable = canManageAccess && trusted && target.manageable;
    return (
      <>
        <GlassList
          caption={copy('role')}
          footer={
            target.role === 'locked'
              ? `${copy('roleLocked')}: ${copy('lockedBody')}`
              : target.role === 'admin' && !target.isAdmin
                ? copy('legacyAdmin')
                : !target.isAdmin ? copy('adminOnlyForHa') : undefined
          }
        >
          {ASSIGNABLE_ROLES.map((option) => (
            <GlassListRow
              key={option}
              role="radio"
              title={`${copy(ROLE_KEYS[option])}${option === fallback ? ` ${t('settings.house.access.defaultSuffix')}` : ''}`}
              note={copy(ROLE_DESCRIPTION_KEYS[option])}
              selected={role === option}
              value={busy === `role:${option}` ? <GlassLoader size="sm" /> : undefined}
              disabled={!editable || Boolean(busy) || (option === 'admin' && !target.isAdmin)}
              onPress={() => {
                if (editable && role !== option) void saveAssignment(`role:${option}`, target, option, target.grants as PersonalGrant[]);
              }}
            />
          ))}
        </GlassList>
        {role && !ROLES_WITH_PERSONAL_GRANTS.includes(role) ? (
          <GlassList caption={copy('grants')} footer={copy('grantsDescription')}>
            {PERSONAL_GRANTS.map((grant) => {
              const on = target.grants.includes(grant);
              return (
                <GlassListRow
                  key={grant}
                  title={copy(GRANT_KEYS[grant][0])}
                  note={copy(GRANT_KEYS[grant][1])}
                  value={
                    <GlassSwitch
                      checked={on}
                      label={copy(GRANT_KEYS[grant][0])}
                      pending={busy === `grant:${grant}`}
                      disabled={!editable || (Boolean(busy) && busy !== `grant:${grant}`)}
                      onChange={(next) => void saveAssignment(`grant:${grant}`, target, role,
                        next ? [...target.grants, grant] : target.grants.filter((entry) => entry !== grant))}
                    />
                  }
                />
              );
            })}
          </GlassList>
        ) : role ? (
          <p className="glass-list-footer">{copy(role === 'admin' ? 'grantsAdmin' : 'grantsResident')}</p>
        ) : null}
      </>
    );
  };

  const memberMain = (entry: ProfileHouseMember) => {
    const freeAccounts = accountsOnly;
    return (
      <>
        <GlassList caption={t('settings.house.access.ha')}>
          {entry.personEntityId ? (
            <GlassListRow title={t('settings.house.access.person')} note={entry.personEntityId} icon={<UserRound size={17} />} iconShape="square" />
          ) : null}
          {entry.personEditable === false ? <GlassListRow title={t('settings.access.readOnlyPerson')} muted /> : null}
          {canEditPerson(entry) ? (
            <GlassListRow title={t('settings.house.access.nameAndPicture')} icon={<Pencil size={16} />} iconShape="square" opens onPress={() => goTo('name')} />
          ) : null}
          {entry.userId ? (
            <GlassListRow
              title={t('settings.house.access.account')}
              note={account && !account.isActive ? t('settings.house.access.disabled') : undefined}
              value={account?.name ?? t('settings.house.access.accountYes')}
              icon={<ShieldCheck size={16} />}
              iconShape="square"
            />
          ) : (
            <GlassListRow title={t('settings.house.access.noAccount')} icon={<ShieldCheck size={16} />} iconShape="square" muted />
          )}
          {personLinking && entry.personEntityId && !entry.userId && canEditPerson(entry) ? (
            <GlassListRow command title={t('settings.house.access.linkAccount')} disabled={freeAccounts.length === 0}
              note={freeAccounts.length === 0 ? t('settings.house.access.noFreeAccounts') : undefined} onPress={() => goTo('link')} />
          ) : null}
          {personLinking && entry.personEntityId && entry.userId && canEditPerson(entry) ? (
            <GlassListRow command title={t('settings.access.unlink.action')} onPress={() => goTo('unlink')} />
          ) : null}
          {personLinking && !entry.personEntityId && entry.userId ? (
            <>
              <GlassListRow command title={t('settings.access.link.action')} onPress={() => goTo('link')} />
              {personLinking.create ? <GlassListRow command title={t('settings.house.access.createForAccount')} onPress={() => goTo('create')} /> : null}
            </>
          ) : null}
        </GlassList>
        {noticeLine}
        {entry.userId && canReadRoles ? (
          account ? roleRows(account) : listStatus === 'loading' ? (
            <GlassList caption={copy('role')}><GlassSkeleton shape="rows" label={copy('loading')} /></GlassList>
          ) : listStatus === 'error' ? (
            <GlassList caption={copy('role')}><GlassListRow title={copy('loadError')} action={{ label: copy('retry'), onPress: () => void load() }} /></GlassList>
          ) : null
        ) : entry.userId && roleLine(entry) ? (
          <GlassList caption={copy('role')}><GlassListRow title={roleLine(entry)} /></GlassList>
        ) : null}
        {!canManageAccess ? <p className="glass-list-footer">{t('settings.house.access.readOnly')}</p> : null}
      </>
    );
  };

  const memberLink = (entry: ProfileHouseMember) => {
    // A person chooses one of the accounts without a person; an account chooses one of the people without an account.
    const options = entry.personEntityId
      ? accountsOnly.map((option) => ({ id: option.userId as string, name: option.name, note: undefined as string | undefined }))
      : rankLinkCandidates(entry.name, members).map(({ member: option, sameName }) => ({
        id: option.personEntityId as string, name: option.name, note: sameName ? t('settings.access.link.sameName') : undefined,
      }));
    const confirm = () => {
      if (!personLinking || !linkChoice) return;
      const personEntityId = entry.personEntityId ?? linkChoice;
      const userId = entry.personEntityId ? linkChoice : (entry.userId as string);
      const personName = entry.personEntityId ? entry.name : options.find((option) => option.id === linkChoice)?.name ?? entry.name;
      void runLink('link', () => personLinking.link(personEntityId, userId), t('settings.access.link.done', { name: personName }),
        entry.personEntityId ? { kind: 'member', id: entry.id, step: 'main' } : null);
    };
    return (
      <>
        <GlassList
          caption={entry.personEntityId ? t('settings.house.access.chooseAccount', { name: entry.name }) : t('settings.house.access.choosePerson', { name: entry.name })}
          footer={entry.personEntityId ? undefined : t('settings.access.link.description')}
        >
          {options.length === 0 ? (
            <GlassListRow title={entry.personEntityId ? t('settings.house.access.noFreeAccounts') : t('settings.access.link.noCandidates')} muted />
          ) : options.map((option) => (
            <GlassListRow key={option.id} role="radio" title={option.name} note={option.note} selected={linkChoice === option.id} icon={<Link2 size={16} />} iconShape="square" onPress={() => setLinkChoice(option.id)} />
          ))}
        </GlassList>
        {noticeLine}
        <div className="flex gap-2">
          <GlassButton variant="pill" size="compact" className="is-quiet flex-1" disabled={busy !== null} onClick={() => goTo('main')}>{t('settings.house.access.back')}</GlassButton>
          <GlassButton variant="pill" size="compact" className="flex-1" disabled={!linkChoice || busy !== null} pending={busy === 'link'} onClick={confirm}>
            {busy === 'link' ? <GlassLoader size="sm" /> : null}
            {t('settings.access.link.confirm')}
          </GlassButton>
        </div>
      </>
    );
  };

  const memberUnlink = (entry: ProfileHouseMember) => (
    <>
      <GlassList caption={t('settings.access.unlink.title', { name: entry.name })} footer={t('settings.access.unlink.description')}>
        <GlassListRow title={entry.name} note={account?.name} icon={<Unlink2 size={16} />} iconShape="square" />
      </GlassList>
      {noticeLine}
      <div className="flex gap-2">
        <GlassButton variant="pill" size="compact" className="is-quiet flex-1" disabled={busy !== null} onClick={() => goTo('main')}>{t('settings.house.access.back')}</GlassButton>
        <GlassButton variant="pill" size="compact" className="flex-1" disabled={busy !== null} pending={busy === 'unlink'}
          onClick={() => personLinking && entry.personEntityId && void runLink('unlink', () => personLinking.unlink(entry.personEntityId as string),
            t('settings.access.unlink.done', { name: entry.name }), { kind: 'member', id: entry.id, step: 'main' })}>
          {busy === 'unlink' ? <GlassLoader size="sm" /> : null}
          {t('settings.access.unlink.confirm')}
        </GlassButton>
      </div>
    </>
  );

  /** Name and picture of a person, or a new person: for an account (preset), or from "Aggiungi una persona". */
  const personForm = (mode: 'name' | 'create' | 'add', entry: ProfileHouseMember | null) => {
    const name = draftName.trim();
    const existing = name ? findPersonNamed(name, members) : undefined;
    const duplicate = existing && existing.id !== (mode === 'name' ? entry?.id : undefined) ? existing : undefined;
    const changed = mode !== 'name' || (entry !== null && (name !== entry.name || draftPicture !== undefined));
    const valid = name.length > 0 && name.length <= 255 && !duplicate && changed;
    const save = () => {
      if (!personLinking || !valid) return;
      if (mode === 'name' && entry?.personEntityId) {
        void runLink('save', () => personLinking.edit(entry.personEntityId as string, {
          ...(name !== entry.name ? { name } : {}),
          ...(draftPicture !== undefined ? { picture: draftPicture } : {}),
        }), t('settings.access.edit.done', { name }), { kind: 'member', id: entry.id, step: 'main' });
        return;
      }
      const create = personLinking.create;
      if (!create) return;
      const userId = mode === 'create' ? entry?.userId ?? null : draftAccount || null;
      void runLink('save', () => create(name, userId, draftPicture instanceof Blob ? draftPicture : null), t('settings.access.create.done', { name }), null);
    };
    return (
      <>
        <GlassList
          caption={mode === 'name' && entry ? t('settings.access.edit.title', { name: entry.name })
            : mode === 'create' && entry ? t('settings.access.create.titleForAccount', { name: entry.name })
              : t('settings.access.create.title')}
          footer={duplicate
            ? t(duplicate.hasAccount === false && mode === 'create' ? 'settings.access.create.duplicateLinkable' : 'settings.access.create.duplicate')
            : undefined}
        >
          {personLinking?.supportsPictures ? (
            <div className="px-4 py-3">
              <PersonPictureChooser name={name || entry?.name || ''} currentUrl={mode === 'name' ? entry?.avatarUrl : undefined} value={draftPicture} disabled={busy !== null} onChange={setDraftPicture} />
            </div>
          ) : null}
          <div className="px-4 py-3">
            <GlassTextInput label={t('settings.access.create.nameLabel')} value={draftName} maxLength={255} clearLabel={t('settings.house.access.clearName')}
              describeProblem={() => t('settings.house.access.nameTooLong')} disabled={busy !== null} onCommit={setDraftName} onInput={setDraftName} />
          </div>
        </GlassList>
        {mode === 'add' && accountsOnly.length > 0 ? (
          <GlassList caption={t('settings.access.create.accountLabel')}>
            {[{ id: '', name: t('settings.access.create.noAccount') }, ...accountsOnly.map((option) => ({ id: option.userId as string, name: option.name }))].map((option) => (
              <GlassListRow key={option.id || 'none'} role="radio" title={option.name} selected={draftAccount === option.id} onPress={() => setDraftAccount(option.id)} />
            ))}
          </GlassList>
        ) : null}
        {noticeLine}
        <div className="flex gap-2">
          {mode !== 'add' ? (
            <GlassButton variant="pill" size="compact" className="is-quiet flex-1" disabled={busy !== null} onClick={() => goTo('main')}>{t('settings.house.access.back')}</GlassButton>
          ) : null}
          <GlassButton variant="pill" size="compact" className="flex-1" disabled={!valid || busy !== null} pending={busy === 'save'} onClick={save}>
            {busy === 'save' ? <GlassLoader size="sm" /> : null}
            {mode === 'name' ? t('settings.access.picture.save') : t('settings.access.create.confirm')}
          </GlassButton>
        </div>
      </>
    );
  };

  const rolesSheet = (
    <>
      <GlassList caption={t('settings.house.access.roles')} footer={copy('note')}>
        {ASSIGNABLE_ROLES.map((option) => (
          <GlassListRow key={option} title={copy(ROLE_KEYS[option])} note={copy(ROLE_DESCRIPTION_KEYS[option])} />
        ))}
      </GlassList>
      {!trusted ? <p role="status" className="glass-list-footer">{`${copy('lockedTitle')}. ${copy('lockedBody')}`}</p> : null}
      {canReadRoles && list ? (
        <GlassList footer={resetAsked ? copy('resetBody') : copy('resetDescription')}>
          <GlassListRow
            command
            className="is-danger"
            title={resetAsked ? copy('resetConfirm') : copy('reset')}
            value={busy === 'reset' ? <GlassLoader size="sm" /> : undefined}
            disabled={busy !== null}
            onPress={() => (resetAsked ? void resetPolicy() : setResetAsked(true))}
          />
        </GlassList>
      ) : null}
      {noticeLine}
    </>
  );

  const sheetTitle = sheet?.kind === 'roles'
    ? t('settings.house.access.rolesRow')
    : sheet?.kind === 'add'
      ? t('settings.house.access.addPerson')
      : member?.name ?? '';

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-people">
      {notice && !sheet ? noticeLine : null}
      <GlassList caption={t('settings.access.peopleTitle')} ariaLabel={t('settings.access.peopleTitle')}>
        {people.length === 0 ? <GlassListRow title={t('settings.house.access.noPeople')} muted /> : people.map(memberRow)}
        {personLinking?.create ? (
          <GlassListRow command title={t('settings.house.access.addPerson')} onPress={() => {
            setNotice(null);
            setDraftName('');
            setDraftPicture(undefined);
            setDraftAccount('');
            setSheet({ kind: 'add' });
          }} />
        ) : null}
      </GlassList>
      {accountsOnly.length > 0 ? (
        <GlassList caption={t('settings.access.accountsTitle')} ariaLabel={t('settings.access.accountsTitle')} footer={personLinking ? t('settings.access.accountsDescriptionLinkable') : t('settings.access.accountsDescription')}>
          {accountsOnly.map(memberRow)}
        </GlassList>
      ) : null}
      <GlassList caption={t('settings.house.access.roles')} ariaLabel={t('settings.house.access.roles')}>
        <GlassListRow
          title={t('settings.house.access.rolesRow')}
          note={ASSIGNABLE_ROLES.slice(0, 3).map((option) => copy(ROLE_KEYS[option])).join(', ')}
          icon={<ShieldCheck size={17} />}
          iconShape="square"
          tone="security"
          opens
          onPress={() => {
            setNotice(null);
            setResetAsked(false);
            setSheet({ kind: 'roles' });
          }}
        />
      </GlassList>
      {!canManageAccess ? <p className="glass-list-footer">{t('settings.house.access.readOnly')}</p> : null}

      <GlassSheet isOpen={sheet !== null && (sheet.kind !== 'member' || member !== null)} onClose={close} title={sheetTitle}
        detail={sheet?.kind === 'member' && member ? roleLine(member) : undefined}>
        <div className="flex flex-col gap-[22px]">
          {sheet?.kind === 'roles' ? rolesSheet : null}
          {sheet?.kind === 'add' ? personForm('add', null) : null}
          {sheet?.kind === 'member' && member ? (
            sheet.step === 'link' ? memberLink(member)
              : sheet.step === 'unlink' ? memberUnlink(member)
                : sheet.step === 'name' ? personForm('name', member)
                  : sheet.step === 'create' ? personForm('create', member)
                    : memberMain(member)
          ) : null}
        </div>
      </GlassSheet>
    </div>
  );
}

export default SettingsPeoplePage;
