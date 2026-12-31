import React from "react";
import { clsx } from "clsx";
import { ChevronRight } from "lucide-react";
import { useI18n } from "../../../../i18n/I18nProvider";
import { usePanelsTranslations } from "../../../../i18n/panelsTranslations";
import type { MockEntityStateMap } from "../../../../types/ha";
import type { MembersPresenceEntry } from "../../../settings/types";
import type { StateChange } from "../../model/security";
import {
  MEMBERS_MAP_ENABLED,
  memberBattery,
  memberIsHome,
} from "../../model/panelRules";
import { entityChangedAt, formatPanelSpan } from "../../model/panelTime";
import { useMembersDay, usePanelTechnicalEntities } from "../panelData";
import type { PanelEntry, PanelSpec } from "../registry";
import { accentOf } from "./shared";
import "./data.css";

/*
 * Who is at home (sezioni/pannello-persone.html, version A): the count, the people at home
 * large, those out on rows with where they are, and what happened today. A person opens a
 * page with their details and their day. The battery of a phone appears only when its
 * sensor is found. The map stays behind an option that is off, until the household agrees.
 */

export type MembersPanelInput = {
  name: string;
  /** The entity of the card: what the panel belongs to, as for every other device. Without it, its name. */
  entityId?: string;
  members: MembersPresenceEntry[];
  haStates: MockEntityStateMap;
  mapEnabled?: boolean;
  /** Today's changes of each person, when a page already has them: tests and the lab. */
  givenDay?: { from: number; changes: Record<string, StateChange[]> } | null;
};

const clock = (time: number, locale: string) =>
  new Date(time).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });

const MEMBER_COLOURS = ["#30d158", "#0a84ff", "#ff9f0a", "#bf5ae2", "#ff453a"];
const LOW_BATTERY = 20;
const QUIET_STATES = new Set(["unknown", "unavailable"]);

/** Places the people of the house inside the frame, with no map tiles behind them. */
function mapPins(members: MembersPresenceEntry[]) {
  const located = members.filter(
    (member) =>
      typeof member.latitude === "number" &&
      typeof member.longitude === "number",
  );
  if (located.length === 0) return [];
  const lats = located.map((member) => member.latitude as number);
  const lons = located.map((member) => member.longitude as number);
  const [minLat, maxLat, minLon, maxLon] = [
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lons),
    Math.max(...lons),
  ];
  return located.map((member) => ({
    id: member.personEntityId,
    initial: (member.name.trim().charAt(0) || "?").toUpperCase(),
    x:
      maxLon === minLon
        ? 50
        : 12 +
          (((member.longitude as number) - minLon) / (maxLon - minLon)) * 76,
    y:
      maxLat === minLat
        ? 50
        : 88 -
          (((member.latitude as number) - minLat) / (maxLat - minLat)) * 76,
  }));
}

/** How far a person is from home, in kilometres, when both places are known. */
export function memberDistanceKm(
  member: Pick<MembersPresenceEntry, "latitude" | "longitude">,
  haStates: MockEntityStateMap,
): number | null {
  const home = haStates["zone.home"]?.rawAttributes;
  const [lat1, lon1, lat2, lon2] = [
    member.latitude,
    member.longitude,
    home?.latitude,
    home?.longitude,
  ];
  if (
    typeof lat1 !== "number" ||
    typeof lon1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lon2 !== "number"
  )
    return null;
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) *
      Math.cos(lat2 * rad) *
      Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type MemberMove = {
  t: number;
  personId: string;
  kind: "arrivedHome" | "leftHome" | "arrivedAt" | "left";
  zone?: string;
};

/** The moves of today, oldest first: the state at midnight is where the day starts, not a move. */
export function memberMoves(
  changes: Record<string, StateChange[]>,
  from: number,
): MemberMove[] {
  const moves: MemberMove[] = [];
  Object.entries(changes).forEach(([personId, list]) => {
    const known = list
      .filter((change) => !QUIET_STATES.has(change.state))
      .filter(
        (change, index, all) =>
          index === 0 || all[index - 1].state !== change.state,
      );
    known.forEach((change, index) => {
      if (change.t <= from + 1000) return;
      const before = known[index - 1]?.state;
      if (change.state === "home")
        moves.push({ t: change.t, personId, kind: "arrivedHome" });
      else if (change.state === "not_home") {
        if (before === "home" || before === undefined)
          moves.push({ t: change.t, personId, kind: "leftHome" });
        else moves.push({ t: change.t, personId, kind: "left", zone: before });
      } else
        moves.push({
          t: change.t,
          personId,
          kind: "arrivedAt",
          zone: change.state,
        });
    });
  });
  return moves.sort((a, b) => a.t - b.t);
}

function Avatar({
  member,
  colour,
  size,
  home,
  battery,
}: {
  member: MembersPresenceEntry;
  colour: string;
  size: "small" | "large";
  home: boolean;
  battery?: number | null;
}) {
  return (
    <span
      className={clsx(
        "panel-person-avatar",
        size === "large" && "is-large",
        home && "is-home",
      )}
      aria-hidden="true"
      style={member.avatarUrl ? undefined : { background: colour }}
    >
      {member.avatarUrl ? (
        <img src={member.avatarUrl} alt="" />
      ) : (
        (member.name.trim().charAt(0) || "?").toUpperCase()
      )}
      {size === "large" && typeof battery === "number" ? (
        <span
          className={clsx(
            "panel-person-badge",
            battery < LOW_BATTERY && "is-low",
          )}
        >
          {Math.round(battery)}%
        </span>
      ) : null}
    </span>
  );
}

function BatteryLevel({ value }: { value: number }) {
  return (
    <span
      className={clsx("panel-person-battery", value < LOW_BATTERY && "is-low")}
    >
      <i
        aria-hidden="true"
        style={
          {
            "--level": Math.max(0, Math.min(1, value / 100)),
          } as React.CSSProperties
        }
      />
      {Math.round(value)}%
    </span>
  );
}

function useMembersSpec({
  name,
  entityId,
  members,
  haStates,
  mapEnabled = MEMBERS_MAP_ENABLED,
  givenDay,
}: MembersPanelInput): PanelSpec {
  const pt = usePanelsTranslations();
  const { locale } = useI18n();
  const technicalEntities = usePanelTechnicalEntities();
  const [openId, setOpenId] = React.useState<string | null>(null);
  const fetchedDay = useMembersDay(
    givenDay === undefined
      ? members.map((member) => member.personEntityId)
      : [],
  );
  const day = givenDay === undefined ? fetchedDay : givenDay;
  const now = Date.now();
  const spanWords = {
    min: pt("spanMin"),
    hour: pt("spanHour"),
    day: pt("spanDay"),
  };
  const span = (ms: number) => formatPanelSpan(ms, spanWords);

  const colourOf = (member: MembersPresenceEntry) =>
    MEMBER_COLOURS[
      Math.max(0, members.indexOf(member)) % MEMBER_COLOURS.length
    ];
  const batteryOf = (member: MembersPresenceEntry) =>
    memberBattery(member.trackerEntityIds, haStates, technicalEntities);
  const home = members.filter((member) => memberIsHome(member.state));
  const away = members.filter((member) => !memberIsHome(member.state));

  const place = (member: MembersPresenceEntry) => {
    if (memberIsHome(member.state)) return pt("mbHome");
    return (
      member.locationLabel?.trim() ||
      (member.state === "not_home" ? pt("mbAway") : pt("mbUnknownPlace"))
    );
  };
  const sinceOf = (member: MembersPresenceEntry) => {
    const changedAt = entityChangedAt(haStates[member.personEntityId]);
    return changedAt === null ? null : span(now - changedAt);
  };
  const distanceOf = (member: MembersPresenceEntry) => {
    if (memberIsHome(member.state)) return null;
    const km = memberDistanceKm(member, haStates);
    if (km === null || km < 0.5) return null;
    return pt("mbKm", {
      km:
        km < 10
          ? (Math.round(km * 10) / 10).toLocaleString(locale)
          : Math.round(km).toLocaleString(locale),
    });
  };
  const awayLine = (member: MembersPresenceEntry) => {
    const since = sinceOf(member);
    const where = since
      ? pt("mbAwaySince", { zone: place(member), time: since })
      : place(member);
    const km = distanceOf(member);
    return km ? `${where} · ${km}` : where;
  };

  const moveWords = (move: MemberMove) => {
    if (move.kind === "arrivedHome") return pt("mbMoveHome");
    if (move.kind === "leftHome") return pt("mbMoveOut");
    if (move.kind === "arrivedAt")
      return pt("mbMoveTo", { zone: move.zone ?? "" });
    return pt("mbMoveFrom", { zone: move.zone ?? "" });
  };
  const moves = day ? memberMoves(day.changes, day.from) : null;
  const dayList = (personId?: string) => {
    const list = (moves ?? []).filter(
      (move) => !personId || move.personId === personId,
    );
    return (
      <ol className="panel-members-day">
        {list.length === 0 ? (
          <li className="is-empty">{pt("mbNoMoves")}</li>
        ) : (
          list.map((move) => {
            const member = members.find(
              (entry) => entry.personEntityId === move.personId,
            );
            return (
              <li key={`${move.personId}-${move.t}`}>
                <time>{clock(move.t, locale)}</time>
                <i
                  aria-hidden="true"
                  style={{ background: member ? colourOf(member) : undefined }}
                />
                <span>
                  <b>{member?.name ?? move.personId}</b> {moveWords(move)}
                </span>
              </li>
            );
          })
        )}
      </ol>
    );
  };

  const open =
    members.find((member) => member.personEntityId === openId) ?? null;
  const facts: Array<{
    key: string;
    title: string;
    value: string;
    low?: boolean;
  }> = [];
  if (open) {
    const entity = haStates[open.personEntityId];
    const changedAt = entityChangedAt(entity);
    const updatedAt = entityChangedAt(entity, "__last_updated");
    const battery = batteryOf(open);
    if (changedAt !== null)
      facts.push({
        key: "from",
        title: memberIsHome(open.state) ? pt("mbHomeFrom") : pt("mbAwayFrom"),
        value: clock(changedAt, locale),
      });
    if (battery !== null)
      facts.push({
        key: "phone",
        title: pt("mbPhone"),
        value: `${Math.round(battery)}%`,
        low: battery < LOW_BATTERY,
      });
    if (updatedAt !== null)
      facts.push({
        key: "updated",
        title: pt("mbUpdated"),
        value:
          now - updatedAt < 60000
            ? pt("now")
            : pt("ago", { time: span(now - updatedAt) }),
      });
  }
  const page = open
    ? {
        title: open.name,
        onBack: () => setOpenId(null),
        content: (
          <div className="panel-members-person">
            <div className="panel-members-who">
              <Avatar member={open} colour={colourOf(open)} size="small" home={memberIsHome(open.state)} />
              <span className={clsx(memberIsHome(open.state) && 'is-home')}>
                {memberIsHome(open.state) ? (sinceOf(open) ? pt('mbHomeSince', { time: sinceOf(open) as string }) : place(open)) : awayLine(open)}
              </span>
            </div>
            {facts.length > 0 ? (
              <div className="panel-sensor-stats panel-members-facts">
                {facts.map((fact) => (
                  <span key={fact.key}>
                    <span>{fact.title}</span>
                    <b className={clsx(fact.low && "is-low")}>{fact.value}</b>
                  </span>
                ))}
              </div>
            ) : null}
            {moves ? (
              <>
                <p className="panel-members-title">{pt("mbTheirDay")}</p>
                {dayList(open.personEntityId)}
              </>
            ) : null}
          </div>
        ),
      }
    : undefined;

  const pins = mapEnabled ? mapPins(members) : [];
  const openPerson = (member: MembersPresenceEntry) => () =>
    setOpenId(member.personEntityId);
  const overview =
    members.length === 0 ? (
      <p className="panel-members-none">{pt("mbNobody")}</p>
    ) : (
      <div className="panel-members">
        <div className="panel-members-side">
          {pins.length > 0 ? (
            <div
              className="panel-members-map"
              role="img"
              aria-label={pt("mbMapAria")}
            >
              {pins.map((pin) => (
                <span
                  key={pin.id}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                >
                  {pin.initial}
                </span>
              ))}
            </div>
          ) : null}
          <p className="panel-members-count">
            <b>{home.length}</b>
            <span>{pt(home.length === 1 ? "mbCountOne" : "mbCountMany")}</span>
          </p>
          {home.length > 0 ? (
            <div className="panel-members-home">
              {home.map((member) => {
                const since = sinceOf(member);
                return (
                  <button
                    key={member.personEntityId}
                    type="button"
                    className="panel-members-at"
                    onClick={openPerson(member)}
                  >
                    <Avatar
                      member={member}
                      colour={colourOf(member)}
                      size="large"
                      home
                      battery={batteryOf(member)}
                    />
                    <b>{member.name}</b>
                    {since ? (
                      <small>{pt("mbSince", { time: since })}</small>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="panel-members-home is-empty">{pt("mbNobodyHome")}</p>
          )}
          {away.length > 0 ? (
            <>
              <p className="panel-members-title">{pt("mbOut")}</p>
              <div className="panel-members-away">
                {away.map((member) => {
                  const battery = batteryOf(member);
                  return (
                    <button
                      key={member.personEntityId}
                      type="button"
                      className="panel-person"
                      onClick={openPerson(member)}
                    >
                      <Avatar
                        member={member}
                        colour={colourOf(member)}
                        size="small"
                        home={false}
                      />
                      <span className="panel-person-text">
                        <b>{member.name}</b>
                        <span>{awayLine(member)}</span>
                      </span>
                      {battery !== null ? (
                        <BatteryLevel value={battery} />
                      ) : null}
                      <ChevronRight
                        className="panel-person-chevron"
                        size={16}
                        strokeWidth={2.4}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
        {moves ? (
          <div className="panel-members-side">
            <p className="panel-members-title">{pt("mbToday")}</p>
            {dayList()}
          </div>
        ) : null}
      </div>
    );

  return {
    owner: entityId ?? name,
    name,
    status:
      members.length === 0
        ? pt("mbNobody")
        : pt("mbSub", { home: home.length, away: away.length }),
    layout: "members",
    noRow: true,
    accent: accentOf("48 209 88"),
    tint: home.length > 0,
    heroKind: "data",
    hero: null,
    free: overview,
    controls: [],
    // The page of a person takes the place of the overview, under the same header.
    page,
  };
}

export const membersEntry: PanelEntry<MembersPanelInput> = {
  useSpec: useMembersSpec,
};
