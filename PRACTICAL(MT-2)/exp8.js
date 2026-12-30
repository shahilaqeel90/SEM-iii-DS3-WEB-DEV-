const db = connect('mongodb://127.0.0.1:27017/studentDB');

db.students.deleteMany({});

const result = db.students.insertMany([
  { name: 'Rohit Bhattacharyya', age: 19, branch: 'CSE-DS', semester: 3 },
  { name: 'Riya Sharma',         age: 21, branch: 'CSE-DS', semester: 3 },
  { name: 'Aman Verma',          age: 22, branch: 'IT',     semester: 5 },
  { name: 'Neha Singh',          age: 20, branch: 'CSE',    semester: 3 },
  { name: 'Karan Gupta',         age: 23, branch: 'ECE',    semester: 7 }
]);
print('Inserted records : ' + Object.keys(result.insertedIds).length);


printjson(db.students.find({ age: { $gt: 20 } }).toArray());

printjson(db.students.updateOne({ name: 'Riya Sharma' }, { $set: { age: 25 } }));
printjson(db.students.find({ name: 'Riya Sharma' }).toArray());

printjson(db.students.deleteOne({ name: 'Aman Verma' }));

printjson(db.students.find().toArray());
