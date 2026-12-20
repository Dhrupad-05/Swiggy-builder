import test from 'node:test'
import assert from 'node:assert/strict'
import * as m from '../public/model.js'
test('0 cart, coupon and single kitchen',()=>{
assert.equal(m.change({1:1},0,1),null)
assert.deepEqual(m.change({1:1},1,-1),{})
assert.equal(m.bill({4:1}).total,365)
assert.equal(m.bill({4:1},true).total,345)
assert.equal(m.bill({7:1},true).discount,0)
})
test('M1 Mess+ forecast and protein value',()=>{assert.equal(m.forecast('Thu','Dinner','KP 7',{}).expected,135)
assert.equal(m.forecast('Thu','Dinner','KP 7',{'KP 7/Thu/Dinner':[30]}).expected,100)
assert.equal(m.value({protein:25},65),38.5)})
test('M2 GateSync pickup slots and curfew',()=>{let s={now:'20:25',walk:6,curfew:'21:00',slots:1}
assert.equal(m.gate(s,25).leave,'20:42')
assert.ok(m.gate(s,31).reason)
assert.ok(m.gate({...s,pool:true,slots:0},12).reason)
assert.ok(m.gate({...s,zone:'Hostel hub'},12).reason)})
