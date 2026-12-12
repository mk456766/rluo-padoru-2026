// Offline design estimate. Run with node docs/balance.mjs
const price = [10,500,50000,5e6,12e7,24e8,48e9,96e10,192e11,384e12]
const base = [1,10,85,2000,5e4,125e4,3e7,75e7,18e9,45e10]
const rate = [1.15,1.1,1.11,1.12,1.13,1.14,1.15,1.16,1.17,1.18]
const upgrades = price.map(p=>[5,20,80,200,500,1000,2000,4000,8000,16000].map(k=>k*p))
upgrades.push([300,2000,4e4,3e6,2e8,1e10,5e11,3e13,2e15,1e17])
const B = 25e16
const milestones=[10,25,50,100,150,200,250,300]
function output(i,n,u){
  const count=milestones.filter(x=>x<=n).length
  return base[i]*n*(u?1.5+u/2:1)*(count?1.5*2**(count-1):1)
}
function run(seed, visits=3, events=true, wait=false, cap=8, continuous=false){
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32
  const interval=()=>180+Math.floor(random()*241)
  const first=[], rounds=[], badges=new Set()
  let level=0, life=0, clicks=0, collected=0, timer=interval()
  let n,u,cash,boost,burst,cat,target
  function reset(){
    n=Array(10).fill(0); u=Array(11).fill(0)
    cash=boost=burst=cat=0; target=-1
  }
  reset()
  for(let session=0;session<visits*90;session++){
    let sec=0
    while(sec<86400/visits){
      const t=session*86400/visits+sec, online=continuous||sec<600
      const T=1+level*.05, mult=T*(1+badges.size*.01)
      const D=n.reduce((a,x,i)=>a+output(i,x,u[i]),0)*mult
      if(online){
        const next=Math.min(level+cap,Math.floor(Math.sqrt(life/B)))
        if(u.every(x=>x===10)&& next>level && (!wait||next>=Math.min(50,level+cap))){
          level=next; rounds.push([+(t/86400).toFixed(3),level])
          if(level>=50) return {first,rounds,days:t/86400}
          reset();continue
        }
        let best=Infinity, pick, cost
        function offer(id,p,gain){
          const roi=p/gain
          if(roi<best){best=roi;pick=id;cost=p}
        }
        for(let i=0;i<10;i++){
          if(i&&!n[i-1])break
          const old=output(i,n[i],u[i])
          const p=Math.ceil(price[i]*rate[i]**n[i])
          const gain=(output(i,n[i]+1,u[i])-old)*mult
          if(!n[i]||p/gain<86400)offer(i,p,gain)
          if(n[i]&&u[i]<10)offer(10+i,upgrades[i][u[i]],(output(i,n[i],u[i]+1)-old)*mult)
        }
        if(u[10]<10)offer(20,upgrades[10][u[10]],4*(2**u[10]*T+D*.002))
        if(cash>=cost){
          cash-=cost
          if(pick<10){
            if(first[pick]===undefined)first[pick]=t
            if(continuous&&pick===9)return {first}
            n[pick]++
            if((pick<8?[1,25,100]:[1,10,50]).includes(n[pick]))badges.add('n'+pick+'-'+n[pick])
          }else if(++u[pick-10]===10)badges.add('u'+pick)
          continue
        }
        if(events&&timer===0){
          timer=interval();collected++
          const r=random()
          if(r<.35)boost=77
          else if(r<.65||r>=.95){const win=D*(r<.65?900:7200);cash+=win;life+=win}
          else if(r<.85)burst=15
          else if(n[0]){cat=120;target=Math.floor(random()*n.filter(Boolean).length)}
          continue
        }
      }
      const dt=online?1:Math.min(86400/visits-sec,boost||Infinity,cat||Infinity,burst||Infinity)
      const auto=(D+(cat?19*output(target,n[target],u[target])*mult:0))*(boost?7:1)
      const income=dt*(auto+(online?4*(2**u[10]*T+auto*u[10]*.002)*(burst?77:1):0))
      cash+=income;life+=income;sec+=dt
      if(online){timer--; clicks+=4}
      boost=Math.max(0,boost-dt);burst=Math.max(0,burst-dt);cat=Math.max(0,cat-dt)
      if(!online||sec%10===0){
        for(const [key,v] of [['c',clicks],['l',life],['d',D],['r',level],['e',collected]]){
          for(const threshold of goals[key]){
            if(v<threshold) break
            badges.add(key+threshold)
          }
        }
      }
    }
  }
  throw Error(JSON.stringify({first,rounds,life,n,u,D:cash}))
}

const sample=(a)=> {
  const sorted=a.slice().sort((x,y)=>x-y)
  return [sorted[0], sorted[(sorted.length-1)/2], sorted.at(-1)].map(x=>+x.toFixed(3))
}
// Ordinary achievement thresholds from docs/achievements.md.
const goals={
  c:[1,100,500,1000,5000,10000,25000,50000,100000,150000],
  l:[1,100,1e4,1e6,1e8,1e10,1e12,1e14,1e16,1e17,1e18,1e19,1e20,3e20,6.25e20],
  d:[1,100,1e4,1e6,1e8,1e10,1e12,1e13,1e14,1e15],
  r:[1,5,10,15,20,25,30,35,40,50],
  e:[1,5,10,25,50,100]
}
for(const [label,events,wait,continuous] of [['immediate',true,false],['wait8',true,true],['no events',false,false],['continuous',true,false,true]]){
  const results=Array.from({length:events?21:1},(_,i)=>run(Math.imul(i+1,2654435761),3,events,wait,8,continuous))
  console.log(label, {
    ...(!continuous&&{
      days:sample(results.map(r=>r.days)),
      rounds:sample(results.map(r=>r.rounds.length)),
      inTarget:results.filter(r=>r.days>=15&&r.days<=30&&r.rounds.length>=6&&r.rounds.length<=10).length
    }),
    firstSeconds:price.map((_,i)=>sample(results.map(r=>r.first[i])))
  })
}
