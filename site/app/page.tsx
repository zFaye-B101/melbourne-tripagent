'use client';

import Image from 'next/image';
import { useEffect } from 'react';

import { assetUrl, STATIC_EXPORT } from '@/app/lib/base-url';

const PLAN_HREF = assetUrl(STATIC_EXPORT ? 'plan.html' : 'plan');

const NAV_LINKS = [
  { id: 'travel', label: '行前' },
  { id: 'trust', label: '说明' },
];


export default function OnepagePage() {
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const target = document.getElementById(hash);
    if (!target) return;
    window.setTimeout(() => {
      const header = document.querySelector<HTMLElement>('.op-top');
      const offset = (header?.getBoundingClientRect().height ?? 0) + 16;
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - offset,
        behavior: 'auto',
      });
    }, 120);
  }, []);

  function scrollToSection(id: string, behavior: ScrollBehavior) {
    const target = document.getElementById(id);
    if (!target) return;
    const header = document.querySelector<HTMLElement>('.op-top');
    const offset = (header?.getBoundingClientRect().height ?? 0) + 16;
    window.scrollTo({
      top: target.getBoundingClientRect().top + window.scrollY - offset,
      behavior,
    });
  }

  function jump(event: React.MouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    window.history.replaceState(null, '', `#${id}`);
    scrollToSection(id, 'smooth');
  }

  return (
    <main className="op-page">
      <header className="op-top">
        <a className="op-brand" href={assetUrl('')}>
          MELBOURNE TRIPAGENT
        </a>
        <nav aria-label="页面导航" className="op-nav">
          {STATIC_EXPORT && <a href={assetUrl('../')}>版本入口</a>}
          {NAV_LINKS.map((link) => (
            <a
              href={`#${link.id}`}
              key={link.id}
              onClick={(event) => jump(event, link.id)}
            >
              {link.label}
            </a>
          ))}
          <a className="op-top-cta" href={PLAN_HREF}>
            开始排行程
          </a>
        </nav>
      </header>


      <div className="op-scroll">
        <section className="op-hero" data-section="0" id="index">
          <div className="op-hero-image">
            <Image
              alt="墨尔本城市天际线"
              fill
              priority
              sizes="100vw"
              src={assetUrl('melbourne-skyline.webp')}
            />
          </div>
          <div className="op-hero-shade" />
          <div className="op-hero-content">
            <h1>墨尔本行程</h1>
            <div className="op-actions">
              <a className="op-primary" href={PLAN_HREF}>
                开始排行程 <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </section>

        <section className="op-scene op-travel" data-section="3" id="travel">
          <h2 className="op-h2">
            行前准备
          </h2>
          <div className="op-travel-grid">
            <div className="op-travel-item">
              <h3>Myki 与电车</h3>
              <p>电车、火车、公交都要刷 myki；机场 SkyBus 不能刷 myki。免费电车区只覆盖 CBD 一部分，跨出去就要刷。</p>
              <span className="op-small">上车前先看站牌</span>
            </div>
            <div className="op-travel-item">
              <h3>一天四季</h3>
              <p>墨尔本天气变得快。带一件防风外套，夏天也带防晒。</p>
              <span className="op-small">出发前看 BOM</span>
            </div>
            <div className="op-travel-item">
              <h3>预约与门票</h3>
              <p>旧墨尔本监狱、移民博物馆、特殊展览，出发前看官网；市场不用订，但营业日要查。</p>
              <span className="op-small">以官网为准</span>
            </div>
            <div className="op-travel-item">
              <h3>走路量</h3>
              <p>两天大约 2–3 公里，分散在全天。穿舒服的鞋，带爸妈就把节奏调慢。</p>
              <span className="op-small">行程里标了步行分钟</span>
            </div>
          </div>
          <p className="op-sources">
            参考：Transport Victoria · City of Melbourne · Bureau of Meteorology · 各场馆官网
          </p>
        </section>

        <section className="op-scene op-trust" data-section="4" id="trust">
          <div className="op-main">
            <h2 className="op-h2">
              数据说明
            </h2>
            <div className="op-trust-list">
              <div>
                <h3>行程包含</h3>
                <ul>
                  <li>每天的时间安排</li>
                  <li>步行和交通分钟</li>
                  <li>门票与免费项</li>
                  <li>可以换的地点</li>
                </ul>
              </div>
              <div className="op-no">
                <h3>需要确认</h3>
                <ul>
                  <li>实时房价</li>
                  <li>当天天气</li>
                  <li>排队和余票</li>
                  <li>店家一定营业</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="op-trust-cta">
            <a className="op-primary" href={PLAN_HREF}>
              开始排行程 <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="op-foot">
            <span>City of Melbourne Open Data · Wikimedia Commons</span>
            <span>距离为估算 · 不是导航</span>
          </div>
        </section>
      </div>
    </main>
  );
}
