import * as Hello from './hello.eif';
import space_json from './space.json';
import space_data from './space.json.space';

console.log(Hello);
console.log(Hello.HELLO);
console.log(Hello.salute('John'));
console.log('dist', Hello.dist(20, 20, 50, 20));

console.log(space_json);
console.assert(space_json.data.length == (space_json.size.w * space_json.size.h));

console.log('width:', space_data.width);
console.log('height:', space_data.height);
console.log('(2, 3):', space_data.get(2, 3));

