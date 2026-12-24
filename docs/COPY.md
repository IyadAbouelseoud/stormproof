# Copy deck

The English player-facing text for the game, by i18n key. It is lifted unchanged from sections 12 and 13 of the old brief (`docs/archive/rebuild-v1/GAME_REBUILD_BRIEF.md`), so section numbers are the brief's.

**The live words are in `web/src/i18n/game/source/<lane>.txt`**, one line per key: `key | English | العربية`. `cadet.<key>` overrides a line for Cadet. `node qa/play/text.mjs` builds the JSON. What follows below is the older deck: a source of ideas, not of truth. Where the two disagree, the text files win, then `docs/GAME.md`.

Rules for a line:
- One tone: a calm flight crew on the loop. Short, concrete, dry. Drama comes from what happens, not from adjectives.
- Numbers always come from the engine through a `{placeholder}`. Never type one into the copy. A line must be true for every flight it can be shown on.
- A counted thing is written `{n:day}`: the word then follows the number in both languages (يوم، يومان، 3 أيام، 11 يومًا). The words are in `web/src/game/core/text.ts`, `COUNTED`.
- Arabic is written as Arabic, not translated. Speak to one player without a gender where it can be done (noun phrases, "the crew"). Jokes stay kind and never about gambling, food or looks.
- Every new line gets both languages. List Arabic you are unsure of in your handoff note.

One word for one thing:

| Thing | English | Arabic |
|---|---|---|
| What the 2019 forecast said | promised | الموعود |
| What happened | flown, the Sun allowed | الفعلي |
| A storm | geomagnetic storm; Cadet: a storm in Earth's magnetic field. Never "solar storm" | عاصفة جيومغناطيسية؛ للمتدرب: عاصفة في المجال المغناطيسي للأرض |
| 24 November 2022 in Jeddah | the flood | السيل، وسيول جدة للحدث نفسه |
| Places | Cunene, Fonda | كونيني، فوندا |
| The agency | NASA | NASA |
| The archive | the black box | الصندوق الأسود |
| One pass of the camera | strip; three strips make a photo | شريط؛ ثلاثة أشرطة تصنع صورة |

---

## 12. Complete player-facing copy source

This section is the source copy for the rebuild. It is written for an actual game interface: short lines, specific actions, natural speech and little filler. Do not add generic marketing slogans, inflated claims, fake urgency, repeated three-part sentence patterns or “AI assistant” phrasing. Use dynamic values from the engine, not made-up sample values.

**Voice rules**

- Mission Control speaks clearly and calmly. It can be tense when an event happens, but it does not shout at the player every few seconds.
- Use short instructions during action. Put detailed explanations in optional inspection/telemetry panels.
- Cadet mode uses everyday wording. Engineer mode uses the precise technical term beside the value.
- English and Arabic convey the same information, not a literal word-for-word translation.
- Arabic copy uses clear Modern Standard Arabic for mission and technical text. Have a native Arabic reviewer check place names, technical terminology and voice before release.
- Do not add exclamation marks to every success state. Do not call every warning “critical”.

### 12.1 Welcome and setup

| Key | English | العربية |
|---|---|---|
| `welcome.title` | STORMPROOF | ستورمبروف |
| `welcome.subtitle` | The satellite is yours. Keep it flying. | القمر بين يديك. أبقه في المدار. |
| `welcome.start` | Start mission | ابدأ المهمة |
| `welcome.continue` | Continue | متابعة |
| `welcome.archive` | Mission archive | سجل المهمات |
| `welcome.settings` | Settings | الإعدادات |
| `setup.presentation` | How do you want to play? | كيف تريد أن تلعب؟ |
| `setup.cadet` | Cadet | المتدرّب |
| `setup.cadet_desc` | Keep the controls clear. Learn as you go. | واجهة واضحة، وتعلّم أثناء اللعب. |
| `setup.engineer` | Engineer | المهندس |
| `setup.engineer_desc` | Show the measurements and the working details. | اعرض القياسات والتفاصيل التقنية. |
| `setup.players` | Who is on the mission? | من سيشارك في المهمة؟ |
| `setup.solo` | Solo | لاعب واحد |
| `setup.solo_desc` | One pilot runs every station. | لاعب واحد يدير جميع المحطات. |
| `setup.crew` | Crew of four | فريق من أربعة |
| `setup.crew_desc` | Four roles. One shared spacecraft. | أربعة أدوار، ومركبة واحدة. |
| `setup.confirm` | Enter mission control | ادخل إلى مركز المهمة |
| `setup.change_later` | You can change these in Settings. | يمكنك تغيير هذه الخيارات من الإعدادات. |

### 12.2 Main menu and common controls

| Key | English | العربية |
|---|---|---|
| `menu.new` | New mission | مهمة جديدة |
| `menu.resume` | Resume mission | استأنف المهمة |
| `menu.hangar` | Open hangar | افتح الحظيرة |
| `menu.archive` | Mission archive | سجل المهمات |
| `menu.settings` | Settings | الإعدادات |
| `menu.back` | Back | رجوع |
| `menu.confirm` | Confirm | تأكيد |
| `menu.cancel` | Cancel | إلغاء |
| `menu.pause` | Pause | إيقاف مؤقت |
| `menu.resume_game` | Resume | متابعة اللعب |
| `menu.restart` | Restart mission | أعد المهمة |
| `menu.quit` | Leave mission | مغادرة المهمة |
| `menu.quit_confirm` | Your current flight will stay in the archive only if it has been saved. Leave anyway? | لن تُحفظ الرحلة الحالية في السجل إلا إذا حفظتها. هل تريد المغادرة؟ |
| `common.loading` | Loading mission data… | جارٍ تحميل بيانات المهمة… |
| `common.loading_model` | Preparing spacecraft… | جارٍ تجهيز المركبة… |
| `common.retry` | Try again | حاول مجددًا |
| `common.skip` | Skip | تخطَّ |
| `common.close` | Close | إغلاق |
| `common.done` | Done | تم |
| `common.undo` | Undo | تراجع |
| `common.redo` | Redo | إعادة |
| `common.reset` | Reset | إعادة ضبط |
| `common.inspect` | Inspect | فحص |
| `common.details` | Details | التفاصيل |
| `common.on` | On | تشغيل |
| `common.off` | Off | إيقاف |

### 12.3 Mission selection and briefing

| Key | English | العربية |
|---|---|---|
| `mission.select_title` | Choose your mission | اختر مهمتك |
| `mission.select_hint` | Pick a job. Then build a satellite that can do it. | اختر المهمة، ثم صمّم قمرًا قادرًا على تنفيذها. |
| `mission.angola.title` | Watch the Cunene | راقب منطقة كونيني |
| `mission.angola.card` | Keep a drought-watch satellite alive and get its images back to Funda. | أبقِ قمر مراقبة الجفاف في المدار، وأرسل صوره إلى محطة فوندا. |
| `mission.angola.brief` | Cunene needs regular images. Your satellite has to pass over the region, capture useful detail and send the data back to Funda. The real Sun may shorten the mission. | تحتاج منطقة كونيني إلى صور متكررة. يجب أن يمر قمرك فوقها، ويلتقط تفاصيل مفيدة، ثم يرسل البيانات إلى محطة فوندا. وقد تقلّ مدة المهمة بسبب نشاط الشمس الفعلي. |
| `mission.jeddah.title` | Jeddah After Rain | جدة بعد المطر |
| `mission.jeddah.card` | Replay the 24 November 2022 flood. See whether your satellite can get a useful look through the cloud. | أعد محاكاة فيضان 24 نوفمبر 2022. اختبر قدرة قمرك على التقاط صورة مفيدة رغم السحب. |
| `mission.jeddah.brief` | Heavy rain flooded Jeddah on 24 November 2022. Your satellite can only observe the city when it passes overhead. Cloud can block an optical camera. The rain caused the flood; the Sun affects how long your satellite stays in orbit. | تسببت الأمطار الغزيرة بفيضان جدة في 24 نوفمبر 2022. لا يستطيع قمرك مراقبة المدينة إلا عند مروره فوقها، وقد تحجب السحب الكاميرا الضوئية. تسببت الأمطار بالفيضان، أما الشمس فتؤثر في مدة بقاء القمر في المدار. |
| `mission.challenge.2027.title` | Past 2027 on 1.2 million | تجاوز عام 2027 بميزانية 1.2 مليون |
| `mission.challenge.2027.body` | Keep the satellite flying into 2028. The whole mission must cost no more than 1.2 million dollars. | أبقِ القمر في المدار حتى عام 2028، على ألا تتجاوز تكلفة المهمة كاملةً 1.2 مليون دولار. |
| `mission.challenge.solar.title` | Launch into the 2024 solar maximum | أطلق خلال ذروة النشاط الشمسي في 2024 |
| `mission.challenge.solar.body` | Launch in 2024, when solar activity was near its peak, and meet every mission goal. | أطلق في عام 2024، حين كان النشاط الشمسي قريبًا من ذروته، وحاول تحقيق جميع أهداف المهمة. |
| `mission.challenge.storm.title` | Launch into the February 2022 storm | أطلق قبل عاصفة فبراير 2022 |
| `mission.challenge.storm.body` | Launch on 1 February 2022, shortly before the recorded storm, and meet every mission goal. | أطلق في 1 فبراير 2022، قبل العاصفة المسجلة بفترة قصيرة، وحاول تحقيق جميع أهداف المهمة. |
| `brief.objectives` | Mission objectives | أهداف المهمة |
| `brief.threat` | What could go wrong | ما الذي قد يعرقل المهمة؟ |
| `brief.notes` | Mission notes | ملاحظات المهمة |
| `brief.accept` | Accept mission | اقبل المهمة |
| `brief.change_mission` | Choose another mission | اختر مهمة أخرى |
| `brief.target` | Target area | المنطقة المستهدفة |
| `brief.deadline` | Event date | تاريخ الحدث |
| `brief.requirement.revisit` | Pass over the target often enough. | مر فوق المنطقة المستهدفة بالمعدل المطلوب. |
| `brief.requirement.gsd` | Capture the level of detail this mission needs. | التقط الصور بالدقة التي تحتاجها المهمة. |
| `brief.requirement.data` | Send enough data to the ground station. | أرسل كمية البيانات المطلوبة إلى المحطة الأرضية. |
| `brief.requirement.lifetime` | Keep the satellite alive for the required time. | أبقِ القمر في المدار طوال المدة المطلوبة. |
| `brief.requirement.cost` | Stay within the mission budget. | التزم بميزانية المهمة. |
| `brief.requirement.event` | Get a useful observation within the event window. | التقط صورة مفيدة ضمن نافذة الحدث. |
| `brief.limit.jeddah1` | One small satellite revisits a location every few days. It cannot give an hours-ahead flood warning. | يمر القمر الصغير فوق الموقع مرة كل بضعة أيام، لذلك لا يستطيع تقديم إنذار قبل الفيضان بساعات. |
| `brief.limit.jeddah2` | The Sun affects satellite lifetime. It did not cause the rain. | تؤثر الشمس في مدة بقاء القمر في المدار، لكنها لم تتسبب في هطول الأمطار. |
| `brief.limit.jeddah3` | The 6U radar camera is a design study, not a flown instrument. | الكاميرا الرادارية المخصصة لقمر 6U دراسة تصميمية، وليست جهازًا سبق إطلاقه على قمر بهذا الحجم. |
| `brief.limit.data` | Some event figures and estimates come from secondary sources. See Sources for the details. | تستند بعض أرقام الحدث والتقديرات إلى مصادر ثانوية. راجع قسم المصادر للتفاصيل. |

### 12.4 Hangar and assembly

| Key | English | العربية |
|---|---|---|
| `hangar.title` | Satellite hangar | حظيرة الأقمار |
| `hangar.subtitle` | Build the spacecraft that will fly this mission. | جهّز القمر الذي سينفّذ هذه المهمة. |
| `hangar.frame` | Satellite frame | هيكل القمر |
| `hangar.frame.1u` | 1U frame | هيكل 1U |
| `hangar.frame.3u` | 3U frame | هيكل 3U |
| `hangar.frame.6u` | 6U frame | هيكل 6U |
| `hangar.rack` | Parts rack | رف المكونات |
| `hangar.mounts` | Mounting points | نقاط التثبيت |
| `hangar.hint.start` | Pick a part from the rack and fit it to the satellite. | اختر مكونًا من الرف وثبّته على القمر. |
| `hangar.hint.rotate` | Rotate the part before you lock it in. | أدر المكون قبل تثبيته. |
| `hangar.hint.camera` | Drag the empty space to look around the spacecraft. | اسحب المساحة الفارغة لتدُر حول القمر. |
| `hangar.hint.touch` | Tap a part, then tap a mounting point. | المس المكون، ثم المس نقطة التثبيت. |
| `hangar.rotate_cw` | Rotate clockwise | أدر مع عقارب الساعة |
| `hangar.rotate_ccw` | Rotate counter-clockwise | أدر عكس عقارب الساعة |
| `hangar.flip` | Flip part | اقلب المكون |
| `hangar.attach` | Install part | ثبّت المكون |
| `hangar.detach` | Remove part | أزل المكون |
| `hangar.deploy` | Test deployment | اختبر آلية النشر |
| `hangar.explode` | Exploded view | عرض تفكيكي |
| `hangar.hide_shell` | Hide outer shell | أخفِ الغلاف الخارجي |
| `hangar.show_shell` | Show outer shell | أظهر الغلاف الخارجي |
| `hangar.camera.front` | Front view | منظر أمامي |
| `hangar.camera.top` | Top view | منظر علوي |
| `hangar.camera.side` | Side view | منظر جانبي |
| `hangar.camera.orbit` | Free orbit | دوران حر |
| `hangar.reset_view` | Reset view | إعادة ضبط المنظور |
| `hangar.undo` | Undo last change | تراجع عن آخر تغيير |
| `hangar.redo` | Redo change | أعد التغيير |
| `hangar.reset_design` | Reset build | أعد ضبط التصميم |
| `hangar.reset_confirm` | Remove the installed parts and start again? | هل تريد إزالة المكونات المثبتة والبدء من جديد؟ |
| `hangar.socket_wrong` | This part does not fit this mount. | هذا المكون لا يناسب نقطة التثبيت هذه. |
| `hangar.socket_blocked` | This space is already occupied. | هذه المساحة مشغولة بالفعل. |
| `hangar.deploy_blocked` | Deployment is blocked by another component. | يتعذر نشر هذا الجزء بسبب وجود مكون آخر في مساره. |
| `hangar.install_ok` | Part installed. | تم تثبيت المكون. |
| `hangar.fit_title` | Build check | فحص التصميم |
| `hangar.fit_ready` | The design is ready for orbit planning. | التصميم جاهز للانتقال إلى إعداد المدار. |
| `hangar.fit_issues` | Fix the marked items before launch. | أصلح العناصر المحددة قبل الإطلاق. |
| `hangar.next_orbit` | Set the orbit | اضبط المدار |

**Part names:** preserve the canonical catalogue names from `content/text/parts.json` and its Arabic translations. Do not invent new performance attributes or rename IDs. Use the exact catalogue selection to choose the 3D asset variant.

### 12.5 Orbit and launch preparation

| Key | English | العربية |
|---|---|---|
| `orbit.title` | Orbit planning | إعداد المدار |
| `orbit.subtitle` | Change the orbit and watch the mission trade-offs. | غيّر المدار ولاحظ أثر ذلك في المهمة. |
| `orbit.altitude` | Altitude | الارتفاع |
| `orbit.type` | Orbit type | نوع المدار |
| `orbit.sso` | Sun-synchronous | متزامن مع الشمس |
| `orbit.iss` | 51.6° inclination | ميل 51.6° |
| `orbit.target` | Mission target | هدف المهمة |
| `orbit.ground_station` | Ground station | المحطة الأرضية |
| `orbit.green_zone` | All tracked goals pass between {lo} and {hi} km. | تتحقق جميع الأهداف التي يتابعها النظام بين {lo} و{hi} كم. |
| `orbit.no_green_zone` | No altitude in this range meets every tracked goal. | لا يوجد ارتفاع ضمن هذا النطاق يحقق جميع الأهداف التي يتابعها النظام. |
| `orbit.drag_warning` | Too low: atmospheric drag shortens the mission. | المدار منخفض جدًا؛ السحب الجوي يقلل مدة المهمة. |
| `orbit.disposal_warning` | Too high: the design fails the FCC five-year disposal rule. | المدار مرتفع جدًا؛ التصميم لا يحقق قاعدة التخلص الخاصة بهيئة FCC خلال خمس سنوات. |
| `orbit.fit_fail` | This rocket cannot carry the spacecraft into the selected orbit. | لا يستطيع هذا الصاروخ حمل القمر إلى المدار المحدد. |
| `orbit.date` | Launch date | تاريخ الإطلاق |
| `orbit.sun_forecast` | 2019 forecast | توقعات 2019 |
| `orbit.sun_truth` | Observed Sun | الشمس المرصودة |
| `orbit.continue` | Review launch | راجع الإطلاق |
| `launch.title` | Launch control | تحكم الإطلاق |
| `launch.rocket` | Launch vehicle | مركبة الإطلاق |
| `launch.checks` | Final checks | الفحوص النهائية |
| `launch.checks_running` | Running checks… | جارٍ إجراء الفحوص… |
| `launch.ready` | All required checks pass. | نجحت جميع الفحوص المطلوبة. |
| `launch.blocked` | Launch is on hold. Fix the failed checks first. | الإطلاق متوقف. أصلح الفحوص غير الناجحة أولًا. |
| `launch.countdown` | Countdown | العد التنازلي |
| `launch.abort` | Abort launch | أوقف الإطلاق |
| `launch.skip` | Skip sequence | تخطَّ التسلسل |
| `launch.t_minus` | T–{n} | T–{n} |
| `launch.ignition` | Ignition. | اشتعال المحركات. |
| `launch.liftoff` | Liftoff. | انطلق الصاروخ. |
| `launch.stage` | Stage separation. | انفصال المرحلة. |
| `launch.fairing` | Payload fairing clear. | انفصل غطاء الحمولة. |
| `launch.insertion` | Orbit insertion complete. | اكتمل الوصول إلى المدار. |
| `launch.separation` | Spacecraft separation confirmed. | تأكد انفصال القمر عن الصاروخ. |
| `launch.panels` | Solar wings deployed. | نُشرت الألواح الشمسية. |
| `launch.signal` | Signal acquired. Mission control has the spacecraft. | تم التقاط الإشارة. أصبح القمر على اتصال بمركز المهمة. |
| `launch.enter_ops` | Enter mission control | ادخل إلى مركز المهمة |

### 12.6 Orbital Mission Control

| Key | English | العربية |
|---|---|---|
| `ops.title` | Mission control | مركز المهمة |
| `ops.follow` | Follow satellite | تتبّع القمر |
| `ops.earth_view` | Earth view | عرض الأرض |
| `ops.map_view` | Mission map | خريطة المهمة |
| `ops.play` | Resume flight | استأنف الرحلة |
| `ops.pause` | Pause flight | أوقف الرحلة مؤقتًا |
| `ops.speed` | Time speed | سرعة الزمن |
| `ops.day` | Day {day} | اليوم {day} |
| `ops.altitude` | Altitude | الارتفاع |
| `ops.air` | Air density | كثافة الغلاف الجوي |
| `ops.sun` | Sun activity | نشاط الشمس |
| `ops.geomagnetic` | Geomagnetic activity | النشاط المغناطيسي الأرضي |
| `ops.data_stored` | Data on board | البيانات المخزنة |
| `ops.data_sent` | Data sent | البيانات المرسلة |
| `ops.data_lost` | Data lost | البيانات المفقودة |
| `ops.window_approach` | Target pass approaching | اقتراب مرور فوق الهدف |
| `ops.capture` | Capture image | التقط صورة |
| `ops.capture_missed` | Observation window missed. No image was collected. | فاتت نافذة الرصد، ولم تُلتقط صورة. |
| `ops.capture_blocked` | This camera cannot get a usable image in these conditions. | لا تستطيع هذه الكاميرا التقاط صورة صالحة في هذه الظروف. |
| `ops.contact_approach` | Ground-station contact approaching | اقتراب الاتصال بالمحطة الأرضية |
| `ops.transmit` | Transmit data | أرسل البيانات |
| `ops.transmit_done` | {amount} MB sent to Funda. | تم إرسال {amount} MB إلى فوندا. |
| `ops.no_contact` | No ground-station contact is available now. | لا يوجد اتصال متاح بالمحطة الأرضية الآن. |
| `ops.buffer_full` | The data buffer is full. New data may be lost. | ذاكرة البيانات ممتلئة. قد تُفقد البيانات الجديدة. |
| `ops.battery_estimate` | Estimated battery reserve | تقدير احتياطي البطارية |
| `ops.power_margin` | Power margin | هامش الطاقة |
| `ops.forecast_tag` | Forecast data | بيانات متوقعة |
| `ops.observed_tag` | Observed data | بيانات مرصودة |
| `ops.no_data` | No reading available for this day. | لا تتوفر قراءة لهذا اليوم. |
| `ops.data_loss` | {amount} MB of data were lost today. | فُقدت اليوم {amount} MB من البيانات. |
| `ops.reentry` | The satellite has re-entered the atmosphere. | عاد القمر إلى الغلاف الجوي. |
| `ops.still_flying` | The satellite is still in orbit. | لا يزال القمر في المدار. |
| `ops.forecast_limit` | Still in orbit at the end of the forecast: at least {years} years. | ظل القمر في المدار حتى نهاية التوقعات لمدة لا تقل عن {years} سنة. |
| `ops.visual_note` | The space-weather visual is illustrative. The telemetry values come from the mission data. | المؤثرات المرئية للطقس الفضائي توضيحية، أما قياسات لوحة المعلومات فتأتي من بيانات المهمة. |

### 12.7 Storm warning and crew decisions

| Key | English | العربية |
|---|---|---|
| `storm.title` | Geomagnetic storm detected | رُصدت عاصفة مغناطيسية أرضية |
| `storm.date` | {date} · Kp {kp} | {date} · Kp {kp} |
| `storm.body` | A storm record has reached this mission date. Choose how the spacecraft should respond. | وصل سجل العاصفة إلى تاريخ هذه المهمة. اختر طريقة استجابة القمر. |
| `storm.ride_out` | Ride out | واصل التشغيل |
| `storm.ride_out_desc` | Keep the payload on. The current model includes a game-balanced chance of a computer reset and lost stored data. | أبقِ الحمولة قيد التشغيل. يتضمن النموذج الحالي احتمالًا توازنيًا داخل اللعبة لإعادة تشغيل الحاسوب وفقدان البيانات المخزنة. |
| `storm.safe_mode` | Safe mode | الوضع الآمن |
| `storm.safe_mode_desc` | Turn the payload off for this storm day. No new images are collected today. | أوقف الحمولة خلال يوم العاصفة. لن تُلتقط صور جديدة اليوم. |
| `storm.choose` | Choose response | اختر الاستجابة |
| `storm.continue` | Apply decision and continue | طبّق القرار وتابع |
| `storm.vote` | Crew vote | تصويت الطاقم |
| `storm.votes` | {count} of 4 votes cast | تم تسجيل {count} من 4 أصوات |
| `storm.tie` | Tie. The Systems Lead breaks it. | تعادل التصويت. يحسم قائد الأنظمة القرار. |
| `storm.saved` | Decision recorded for this event. | سُجّل القرار لهذا الحدث. |
| `storm.no_event` | No qualifying storm alert on this day. | لا يوجد تنبيه عاصفة مستوفٍ للشروط في هذا اليوم. |

### 12.8 Crew stations and handover

| Key | English | العربية |
|---|---|---|
| `crew.systems` | Systems Lead | قائد الأنظمة |
| `crew.science` | Science Officer | مسؤول العلوم |
| `crew.power` | Power & Spacecraft Engineer | مهندس الطاقة والمركبة |
| `crew.orbit` | Orbit & Communications Officer | مسؤول المدار والاتصالات |
| `crew.handover` | Pass control to {role}. | سلّم التحكم إلى {role}. |
| `crew.ready` | The station is yours. | المحطة الآن تحت مسؤوليتك. |
| `crew.approve` | Approve mission plan | اعتمد خطة المهمة |
| `crew.discuss` | Discuss with crew | ناقش القرار مع الطاقم |
| `crew.optional_name` | Name (optional) | الاسم (اختياري) |
| `crew.all_votes` | Waiting for the crew… | بانتظار تصويت الطاقم… |

### 12.9 Mission debrief and replay

| Key | English | العربية |
|---|---|---|
| `debrief.title` | Mission debrief | مراجعة المهمة |
| `debrief.complete` | Mission complete | اكتملت المهمة |
| `debrief.incomplete` | Mission incomplete | لم تكتمل المهمة |
| `debrief.reentered` | Re-entered on {date} | عاد إلى الغلاف الجوي في {date} |
| `debrief.alive` | Still in orbit on {date}. | لا يزال في المدار في {date}. |
| `debrief.lower_bound` | Still in orbit at the end of the forecast: at least {years} years. | ظل في المدار حتى نهاية التوقعات: {years} سنوات على الأقل. |
| `debrief.sun_took` | The real Sun took {days} days from the plan. | قلّصت ظروف الشمس الفعلية مدة الخطة بمقدار {days} يومًا. |
| `debrief.sun_gave` | The real Sun gave the mission {days} extra days. | منحت ظروف الشمس الفعلية المهمة {days} يومًا إضافيًا. |
| `debrief.causes` | Why it happened | أسباب النتيجة |
| `debrief.requirements` | Mission objectives | أهداف المهمة |
| `debrief.storm_log` | Storm decisions | قرارات العواصف |
| `debrief.best_fix` | Best next change | أفضل تعديل تالٍ |
| `debrief.apply_fix` | Load this design | حمّل هذا التصميم |
| `debrief.patch` | Mission patch | شارة المهمة |
| `debrief.score` | Score | النتيجة |
| `debrief.stars` | Stars | النجوم |
| `debrief.fly_again` | Fly again | أعد الإطلاق |
| `debrief.change_design` | Change the design | عدّل التصميم |
| `debrief.archive` | Save to mission archive | احفظ في سجل المهمات |
| `debrief.copy_code` | Copy mission code | انسخ رمز المهمة |
| `debrief.code_copied` | Mission code copied. | تم نسخ رمز المهمة. |
| `debrief.new_mission` | Choose another mission | اختر مهمة أخرى |

### 12.10 Errors, loading and fallback states

| Key | English | العربية |
|---|---|---|
| `error.webgl` | 3D view is unavailable on this device. You can continue with the mission map and telemetry. | العرض ثلاثي الأبعاد غير متاح على هذا الجهاز. يمكنك متابعة المهمة باستخدام الخريطة وبيانات القياس. |
| `error.webgl_lost` | The graphics view paused. Restore it or continue in map view. | توقّف العرض الرسومي مؤقتًا. أعد تشغيله أو تابع باستخدام الخريطة. |
| `error.model` | This part could not load. A basic model is shown instead. | تعذّر تحميل هذا المكون. يظهر نموذج بديل مبسّط. |
| `error.data` | Mission data did not load. Retry before launching. | لم تُحمّل بيانات المهمة. أعد المحاولة قبل الإطلاق. |
| `error.save` | This browser could not save the mission locally. Export a copy to keep it. | تعذّر حفظ المهمة في هذا المتصفح. صدّر نسخة للاحتفاظ بها. |
| `error.invalid_code` | This mission code is not valid. Check it and try again. | رمز المهمة غير صالح. تحقّق منه ثم حاول مجددًا. |
| `error.offline_ok` | Offline mission data is ready. | بيانات المهمة متاحة دون اتصال بالإنترنت. |
| `error.offline_missing` | This asset is not stored on this device yet. Connect once to load it. | لم يُحفظ هذا الملف على الجهاز بعد. اتصل بالإنترنت مرة واحدة لتحميله. |
| `error.try_map` | Open 2D mission map | افتح خريطة المهمة ثنائية الأبعاد |

### 12.11 Controls help

| Key | English | العربية |
|---|---|---|
| `help.mouse_orbit` | Drag empty space to rotate the view. | اسحب المساحة الفارغة لتدوير المنظور. |
| `help.mouse_zoom` | Use the wheel to zoom. | استخدم عجلة الفأرة للتكبير والتصغير. |
| `help.part_drag` | Drag a part to a highlighted mount. | اسحب المكون إلى نقطة تثبيت مضاءة. |
| `help.part_tap` | Tap a part, then tap a mount. | المس المكون، ثم المس نقطة التثبيت. |
| `help.keyboard_rotate` | Use the arrow keys to rotate the selected part. | استخدم الأسهم لتدوير المكون المحدد. |
| `help.keyboard_confirm` | Press Enter to install. | اضغط Enter للتثبيت. |
| `help.keyboard_escape` | Press Escape to cancel the current action. | اضغط Escape لإلغاء الإجراء الحالي. |
| `help.flight_space` | Space: pause or resume flight. | مفتاح المسافة: إيقاف الرحلة مؤقتًا أو استئنافها. |
| `help.flight_left_right` | Left / Right: step through the timeline. | السهمان الأيمن والأيسر: التنقل في الخط الزمني. |

---

## 13. Editorial rules: keep the game copy human and specific

The supplied Wikipedia link leads to a community-maintained advice page, not a validated AI detector and not a universal writing rulebook. It explicitly says its list is descriptive, that the indicators are not proof of AI authorship, and that some examples may not apply outside Wikipedia. Treat it as a useful warning list, not a “humanizer” recipe.

For STORMPROOF copy:

- Prefer a specific line tied to the player's current action over a broad statement about the importance of space.
- Use ordinary verbs: install, rotate, inspect, launch, pause, send, re-enter.
- Avoid inflated claims such as “revolutionary”, “seamless”, “unprecedented”, “next-generation” and “immersive experience” in player UI.
- Avoid repeatedly framing text as “not X, but Y”.
- Do not use “serves as”, “stands as” or “represents” where a direct verb works.
- Avoid repeating the same three-clause rhythm on every screen.
- Do not make every sentence a slogan. Some labels should simply be labels.
- Do not overuse em dashes, colon-led explanations or title-case headings.
- Avoid false certainty and invented quotes from mission control.
- Keep source-specific technical copy factual. Do not turn a game-balanced result into a scientific claim.
- Read all text aloud. Rewrite any line that sounds like a slide deck instead of something a player would see during play.
