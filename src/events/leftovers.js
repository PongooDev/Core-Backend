import { areTicketsTaken } from "../store/catalog.js";
import { blockbusterConversion } from "./blockbuster2018.js";
import { candyConversion, canConvert, convertLeftover } from "./candyllamas.js";
import { isEventActive, miniBossSeason, mutantStormSeason } from "./events.js";
import { seasonTickets } from "./eventtickets.js";
import { scavengerConversion } from "./hordebash.js";
import { grantMakeGoodItems } from "./makegood2018.js";
import { firecrackerConversion, goldConversion, grantSpringLlamas } from "./springgold.js";
import { stormConversion, stormConversion2018, stormConversion2018Storm } from "./stormllamas.js";
import { snowflakeConversion } from "./winter2017.js";

// What an event's unspent tickets become when it ends (Core-Backend #174), each at the rate its patch notes give:
// Horde Bash's Scavenger Tickets, 1,000 a Scavenger Choice Llama (1.8, events/hordebash.js);
// Fortnitemares' Candy, 500 a Fortnitemares Llama (1.9.1, events/candyllamas.js); the Mutant Storms' Storm Tickets, 1,000
// a Vindertech Llama (1.11, events/stormllamas.js); Survive the Holidays' Snowflake Tickets, 1,000 a Holiday Survival
// Llama (2.3, events/winter2017.js); the storms' return's Storm Tickets, 1,000 a Storm Llama (2.5, events/stormllamas.js).
// Spring It On!'s start turns Seasonal Gold into Firecracker Tickets, 3 to 1 up to 3,000 (2.5, events/springgold.js), a
// conversion of its own (convert). What is left over under the rate is lost ("All other unspent tickets will be lost
// after this event is over"), but for Spring It On!'s end (3.5.1): its Firecracker Tickets make a Spring Llama a 1,000
// and one more for what is left over (events/springgold.js); Into the Storm's end (4.0): its Storm Tickets, 1,000 an Into
// the Storm Llama and one more for what is left over (events/stormllamas.js); Blockbuster's end (5.0): its Blockbuster
// Tickets, 500 a Blockbuster Llama and one more for what is left over (events/blockbuster2018.js).
//
// Epic converted every account once, when the event ended. Accounts are shared by every build, so Core converts one when
// it first loads (QueryProfile, ClientQuestLogin) holding the tickets on a build where the event is over and whose data
// has the event's llama, and notes that on profile0 (coreMigrations, Core's, never sent) so it never happens again:
// tickets earned afterwards on an older build stay. A build where the event still runs (or the admin panel runs it)
// never converts, nor one where a later event or the season has the same tickets (Snowflake Tickets in Season 7 and on 11.30 to
// 11.50, Spring Tickets in Season 8): there they are its own, on 11.30 even in the days before their llama is on sale.
const conversions = [scavengerConversion, candyConversion, stormConversion, snowflakeConversion, stormConversion2018, goldConversion, firecrackerConversion,
  stormConversion2018Storm, blockbusterConversion];
const migration = (conversion) => `eventLeftovers.${conversion.run}`;
const converted = (profile, conversion) => (profile.coreMigrations ?? []).includes(migration(conversion));
const areUsedAgain = (currency) => areTicketsTaken(currency)
  || ([mutantStormSeason, miniBossSeason].some((event) => isEventActive(event)) && seasonTickets().toLowerCase() === currency.toLowerCase());
const holds = (profile, currency) => Object.values(profile.items)
  .some((item) => item.templateId.toLowerCase() === currency.toLowerCase() && item.quantity > 0);

// Converts each ended event's tickets the account holds, if it never has. Returns the llamas granted.
export function convertEventLeftovers(session) {
  const { profile } = session.profile("profile0");
  const granted = [...grantMakeGoodItems(session), ...grantSpringLlamas(session)];
  for (const conversion of conversions) {
    if (converted(profile, conversion) || !conversion.due()) continue;
    const options = conversion.options();
    if (!(conversion.canConvert ? conversion.canConvert() : canConvert(options)) || !holds(profile, options.currency)) continue;
    if (options.llama && areUsedAgain(options.currency)) continue;
    granted.push(...(conversion.convert ? conversion.convert(session)
      : convertLeftover(session, { ...options, ...(conversion.roundUp ? { roundUp: true } : { dropRemainder: true }) })));
    profile.coreMigrations = [...(profile.coreMigrations ?? []), migration(conversion)];
  }
  return granted;
}
