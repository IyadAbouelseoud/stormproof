# Lines to change in other lanes

Status: open. Written by Story for the pass over all lanes. One word for one thing, in both languages.

**One word everywhere**

| Thing | English | Arabic | Where it differs now |
|---|---|---|---|
| The flood of 24 Nov 2022 | the flood | السيل (and سيول جدة for the event) | `orbit.txt`: `order.flood` says الفيضان |
| NASA | NASA | NASA, never ناسا | `launch.txt`: `launch.sun_alt` says ناسا |
| Storm, Engineer | geomagnetic storm | عاصفة جيومغناطيسية | right in all lanes |
| Storm, Cadet | storm in Earth's magnetic field | عاصفة في المجال المغناطيسي للأرض | right in all lanes |
| The rivers and places | Cunene, Fonda | كونيني، فوندا | right in all lanes |
| The target line on a promise | promised | الموعود | right in all lanes |

**Lines**

| Key | Now | Change to | Why |
|---|---|---|---|
| `orbit: order.flood` | الفيضان | السيل | one word |
| `launch: launch.sun_alt` | الشمس كما صورتها ناسا في {date} | الشمس كما رصدتها NASA في {date} | one word, and the same verb as `sun.title` |
| `launch: go.orbit-comms.risk` | We can reach {km} km, but it would stay up {years:year}. | We can reach {km} km, but it would stay up {years:year}. The rule allows five. / نصل إلى {km} كم، لكنه سيبقى {years:year}، والقاعدة تسمح بخمس. | a new player does not see why staying up is a risk |
| `launch: launch.event_left` | {days:day} left to be up there | {days:day} from launch to the flood / {days:day} بين الإطلاق والسيل | "left to be up there" reads two ways |
| `orbit: end.fell_body` | It burned up in the air after {days:day}. | It burned up after {days:day}. / احترق في الغلاف الجوي بعد {days:day}. | "in the air" is extra; the Arabic said "in air" |
| `orbit: storm.standing_why` | … when nothing is at stake. When a photo is at risk, you will be asked. | It follows this order when there is nothing to lose. If a photo is at risk, we ask you. / يتبع القمر هذا الأمر حين لا يكون هناك ما يُفقد. وإن كانت صورة في خطر سألناك. | shorter, and the same "ask" as the crew's vote |
| `hangar: hangar.step.pick.body` (cadet) | العدسة نحو السقف | العدسة إلى الأعلى | the lens looks up, not "at the ceiling" |

**Arabic for a native reader:** `storm.ride` واصل beside `storm.safe` آمن (a verb beside an adjective), and `launch.poll` انطلاق أم توقف.
