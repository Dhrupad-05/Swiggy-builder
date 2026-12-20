export const menu=[
 ['Butter chicken','Curry House',1,139,28,24,false,true],
 ['Paneer tikka','Tandoor Club',8,105,19,19,true,true],
 ['Hyderabadi biryani','Dum & Co.',5,179,26,31,false,false],
 ['Chickpea power bowl','Fresh Fork',3,115,14,16,true,false],
 ['Margherita pizza','Slice Studio',4,270,20,37,true,false],
 ['Chicken & naan','Curry House',6,215,33,24,false,false],
 ['Double cheese burger','Stack Kitchen',7,149,21,33,false,false],
 ['Soya masala','Tandoor Club',8,69,22,19,true,true],
 ['Egg curry','Curry House',1,79,15,24,false,true],
 ['Mint salad','Fresh Fork',3,49,4,16,true,true],
 ['Paneer rice bowl','Dum & Co.',5,149,18,31,true,false],
 ['Dal makhani','Tandoor Club',6,89,12,19,true,true]
].map(([name,shop,img,price,protein,eta,veg,side],id)=>({name,shop,img,price,protein,eta,veg,side,id}))
export function bill(cart,offer=false,pool=false){
 const food=Object.entries(cart).reduce((a,[k,n])=>a+menu[k].price*n,0)
 if(!food)return {total:0}
 const pack=food>=250?30:9,delivery=pool?5:food>=250?35:15,fee=food>=250?15:5,gst=Math.round((food+pack)*.05),discount=offer&&food>=100?20:0
 return {food,pack,delivery,fee,gst,discount,total:food+pack+delivery+fee+gst-discount}
}
export function change(cart,i,n){
 if(Object.keys(cart).some(k=>menu[k].shop!==menu[i].shop))return null
 const next={...cart,[i]:Math.min(20,(cart[i]||0)+n)}
 if(next[i]<=0)delete next[i]
 return next
}
export const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export function forecast(day,meal,hostel,history){
 const i=days.indexOf(day),key=[hostel,day,meal].join('/')
 const seed=(meal==='Lunch'?[32,48,36,116,35,104,27]:[41,35,57,135,45,63,44])[i]
 const samples=history[key]||[]
 const base=Math.round(seed*(hostel==='KP 7'?1:.8))
 const expected=Math.round((base*2+samples.reduce((a,b)=>a+b,0))/(2+samples.length))
 return {expected,key,peak:expected>=80,count:samples.length}
}
export const value=(d,total)=>Math.round(1000*d.protein/total)/10
export function minutes(t){const [h,m]=t.split(':').map(Number);return h*60+m}
export const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export function gate(s,eta){
const now=minutes(s.now),early=now+eta,arrival=s.pool?Math.ceil(early/15)*15:early
const leave=arrival-s.walk-2
const reason=s.zone==='Hostel hub'&&!s.permit?'University pass required. Choose the main gate.':s.pool&&s.slots<=0?'No rider slots left. Try direct pickup.':arrival+5>minutes(s.curfew)?'Too close to curfew. Choose an earlier time.':leave<now?'Too little walking time. Choose a later slot.':''
return {reason,arrival:clock(arrival),leave:clock(leave)}
}
