import { CalendarClock, CloudSun, ExternalLink, Plane, TramFront } from 'lucide-react';


const CARDS = [
  {
    icon: TramFront,
    title: 'Myki 和电车',
    body: '电车、火车、公交都要刷 myki；机场 SkyBus 不能刷 myki。免费电车区只在 CBD 一部分，跨出去要刷。',
  },
  {
    icon: Plane,
    title: '机场进城',
    body: 'Tullamarine 坐 SkyBus 到 Southern Cross，约 30–40 分钟；另买票，落地后留出入境和取行李时间。',
  },
  {
    icon: CalendarClock,
    title: '预约和门票',
    body: '旧墨尔本监狱、移民博物馆、特殊展览，出发前看官网；市场不用订，但营业日要查。',
  },
  {
    icon: CloudSun,
    title: '天气和走路',
    body: '一天四季，带防风外套和防晒；走路多，穿舒服的鞋。',
  },
];

export function PreparePreview() {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {CARDS.map((card) => (
        <article
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          key={card.title}
        >
          <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-800">
            <card.icon aria-hidden="true" className="size-5" />
          </span>
          <h3 className="mt-4 text-lg font-bold text-slate-950">{card.title}</h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">{card.body}</p>
        </article>
      ))}
      <p className="md:col-span-3">
        <a
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          href="https://transport.vic.gov.au/plan-a-journey/visitors-to-victoria"
          rel="noreferrer"
          target="_blank"
        >
          资料入口：Transport Victoria 访客页、Queen Victoria Market、Bureau of
          Meteorology
          <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      </p>
    </div>
  );
}
