import {test} from 'node:test';
import assert from 'node:assert/strict';
import {username} from '../src/lib/validation.ts';
test('Catalog usernames accept only one to thirty-two ASCII letters',()=>{
 for(const value of ['Hayden','a','A'.repeat(32)])assert.equal(username(value),value);
 for(const value of ['',null,3,'user5','user_name','user-name','two names',' user','user ','é','A'.repeat(33)])assert.throws(()=>username(value));
});
