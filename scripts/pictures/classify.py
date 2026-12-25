"""Chooses a movement and equipment for every exercise in src/data/exercises.json. The first matching rule wins."""
import json
import re
from pathlib import Path

DEFAULT = {'Barbell': 'bb', 'Dumbbell': 'db', 'EZ bar': 'ez', 'Kettlebells': 'kb', 'Bands': 'band', 'Medicine ball': 'mball', 'Cable': 'cable:0.9,0.1 stick'}
LOW, HIGH, MID = 'cable:0.95,0.1', 'cable:0.6,2.0', 'cable:1.3,1.1'
BACKLOW = 'cable:-0.9,0.1'

# pattern ; pose ; equipment ("=" keeps the exercise's own)
RULES = f"""
Breaststroke;swim-breast
Backstroke;swim-back
Butterfly$&cardio;swim-fly
Freestyle;swim
Kickboard;swim-board
Aqua;aqua
Shadow Boxing;box-fight
Prowler Sprint|Sled Push;sledpush
Burpees;burpee
High Knees|Fast Skipping;skip
Hill Sprints|^Sprints|Bench Sprint;sprint
Assault Runner;sprint-machine
Jumping Jacks;jacks
Jogging, Treadmill|Running, Treadmill;run-machine
Walking, Treadmill;walk-machine
Running, Outdoor|Trail Running|Shuttle Runs;run
Walking, Outdoor;walk
Hiking|Rucking;walk;pack
Skating;skate
Rope Jumping;jumprope
Rowing, On Water;boat
Rowing, Stationary;row-erg
Recumbent;bike-low
Stationary$|Fan Bike;bike
^Bicycling$;bike-road
Elliptical;elliptical
Stairmaster|Step Mill|Power Stairs;stairs
Butt Kicks;butt-kick
Barbell Ab Rollout$;rollout-stand;bb:0.16
Rollout;rollout;bb:0.16
Ab Roller;rollout;wheel
Barbell Side Bend;side-back
Landmine 180;landmine-turn;landmine
Press Sit-Up;situp-press
Seated Barbell Twist;twist-seat
Air Bike;bike-air
Heel Touchers;crunch-reach
Hanging Knee;hangknee
Suspended Reverse;strap-crunch
Bent-Knee Hip Raise;hipraise
Bottoms Up$|Butt-Ups|Smith Machine Hip Raise;hipraise-up
Cocoons;cocoon
Decline Reverse;crunch-decline-rev
Decline Oblique;crunch-decline-x
Decline Crunch;crunch-decline
Cross-Body Crunch|Elbow to Knee|Oblique Crunches;crunch-cross
Hands Overhead;crunch-over
Dead Bug;deadbug
Seated Flat Bench Leg;pullin-seat
Flat Bench Leg|Flat Bench Lying;legraise-bench
Leg Pull-In|Seated Leg Tucks;pullin
Frog Sit;situp-frog
Gorilla;gorilla
Hanging Leg;hangleg
Hanging Pike;hangpike
Side Jackknife;sidejack
Jackknife;jackknife
Ball Pull-In;pullin-ball
^Plank;plank
Cable Reverse Crunch;crunch-reverse;{LOW}
Reverse Crunch;crunch-reverse
Russian Twist&Cable;twist-ball;cable:0,1.0,-1.2
Russian Twist;twist-floor
Plate Twist;twist-floor;plate
Full Twist;twist-floor;mball
Side Bridge;sideplank
Spider Crawl;spider
Tuck Crunch;crunch-tuck
Legs On;crunch-box
Ball Crunch;crunch-ball
Bosu;crunch-ball;cable:-1.2,0.3
Weighted Crunches;crunch-weight;mball
Kneeling Cable Crunch|^Cable Crunch|^Rope Crunch;crunch-cable;cable:0.55,2.0
Standing Rope Crunch;crunch-cable-stand;cable:0.6,2.1
Seated Crunch;crunch-cable-seat;cable:-0.6,2.0
Judo;judo;cable:0.3,1.9,1.1
Cable Side Bends;side;cable1:0,1.9,1.1
Pallof Press With;pallof-turn;cable:0,1.1,1.3
Pallof;pallof;cable:0,1.1,1.3
Cable Lift;lift-chop;cable:0,0.1,1.2
Wood Chop;chop;cable:0,1.9,-1.2
Dumbbell Side Bend;side;db1
Ball Side Bend;side-over;mball1
Spell Caster;spell;db
Windmills;windmill-body
Double Kettlebell Windmill;windmill;kb
Windmill|Bent Press;windmill;kb1
Figure 8|Pass Between;eight
Crunch Machine;crunch-machine
Medicine Ball Slam;slam-one;mball1
Slam$;slam;mball
Supine One-Arm Overhead;overhead-lying-one;mball1
Supine Two-Arm Overhead;overhead-lying;mball
Supine Chest Throw;throw-up-lying;mball
Parallel Bars$;captain
Otis;situp;plate
Sit-Ups - With Bands;situp;band:0.9,0.1
Sit-Up;situp
Sledgehammer;sledge
Fallout;fallout
^Crunches;crunch
Band Hip Add;leg-side
Cable Hip Add;leg-side
Carioca;carioca
Lateral Bound|Side Standing Long|Lateral Hop;jump-side
Lateral Box Jump;jump-box-side
Cone Hops|Hop-Sprint|Cone Sprint;jump-cone
Thigh Adductor;adduct
Thigh Abductor;abduct
Barbell Curls Lying Against|Prone Incline Curl|Spider Curl;curl-prone
Lying High Bench|Bench Barbell Curl;curl-prone-flat
Concentration Barbell;curl-conc-two
Standing Concentration;curl-conc-stand;db1
Concentration Curls;curl-conc;db1
Reverse Barbell Preacher;curl-preacher;ez
One Arm Dumbbell Preacher|Preacher Hammer;curl-preacher-one;db1
Over Incline Bench;curl-preacher-stand;db1
Cable Preacher;curl-preacher;cable:1.1,0.1 stick
Machine Bicep|Machine Preacher;curl-preacher;lever:1.0,0.7
Preacher;curl-preacher
Drag Curl;curl-drag
High Cable Curls;curl-high;cables:0,1.7
Lying Cable Curl;curl-lying-cable;cable:1.3,0.1 stick
Lying Close-Grip Bar Curl;curl-lying-high
Overhead Cable Curl;curl-overhead
One-Arm Cable Curl;curl-one;cable1:0.95,0.1,0.2
Cable Hammer;curl;{LOW}
Alternate Incline|Flexor Incline|Incline Dumbbell Curl;curl-incline
Incline Hammer Curls;curl-incline;dbn
Inner Biceps Curl&Incline|Seated Dumbbell Inner;curl-wide-seat
Inner-Biceps|Wide-Grip Standing Barbell Curl;curl-wide
Lying Supine Dumbbell Curl;curl-lying
Seated Dumbbell Curl;curl-seat
Alternate Hammer;curl-alt;dbn
Alternate Bicep;curl-alt
Cross Body Hammer;curl-cross;dbn
Hammer Curls;curl;dbn
Plate Curls;curl;plate
Close-Grip EZ-Bar Curl with;curl;ez bandbar:0.03
Leg Curls$;legcurl
Seated Leg Curl;legcurl-seat;legpad:-0.06,-0.04
Band Hamstring Curl;legcurl-seat;ankleband:1.5,0.5 
Standing Leg Curl;legcurl-stand
Ball Leg Curl;ballcurl
Wrist Curl Over A Bench&Dumbbell;wrist-bench;db
Wrist Curl Over;wrist-bench;bb:0.12
Behind The Back Wrist;wrist-behind;bb:0.14
Seated One-Arm Dumbbell Palms;wrist-up;db1
Seated Dumbbell Palms;wrist-up;db
Low-Pulley Wrist;wrist-up;{LOW} stick
Cable Wrist;wrist-up;{LOW} stick
Wrist Curl;wrist-up;bb:0.12
Wrist Rotations;wrist-stand;bb:0.1
Finger Curls;finger;bb:0.14
Pronation|Supination;pronate
Wrist Roller;wrist-roll
Plate Pinch|Plate Hand;pinch
Bottoms-Up Clean;bottoms-up
Farmer|Rickshaw Carry;carry;frame
Curl$&reps|Curls$&reps|Cable Curl;curl
Donkey;calf-donkey
Balance Board;balance
Calf Raises - With Bands;calf;band
Barbell Seated Calf;calf-seat;bbthigh
One-Leg Calf|Seated Calf Raise;calf-seat;bbthigh
Calf Press;calfpress
Reverse Calf;calf-toes
Smith Machine Calf;calf-back;rails
Standing Calf Raises;calf-machine
Barbell Calf|Rocking;calf-back
Calf Raise;calf
Calf-Machine;shrug;plates
Decline&Barbell Bench;bench-decline
Close-Grip Barbell Bench;bench-close
Guillotine|Neck Press|Barbell Bench Press|Pin Presses;bench
Floor Press with Chains;floorpress;bb chains
One Arm Floor Press;floorpress-one;db1
Floor Press&Kettlebell|Leg-Over|Alternating Floor;floorpress-one;kb1
Floor Press&Dumbbell;floorpress;db
Floor Press;floorpress
Front Raise And Pullover;raise-pullover
Decline&Pullover;pullover-decline
Pullover&Dumbbell;pullover;dbc
Pullover;pullover
Decline&Flye;fly-decline
Decline&Skull|Decline&Triceps Extension;skull-decline
Leverage Chest|Leverage Decline|Leverage Incline|^Machine Bench;press-machine
Smith&Decline;bench-decline;bb rails
Smith&Incline&Raise;press-incline-raise;bb rails
Smith&Incline;bench-incline;bb rails
Close-Grip Bench&Smith;bench-close;bb rails
^Smith Machine Bench;bench;bb rails
Decline&Press;bench-decline
Incline&Cable&Fly;fly-incline;cables:-0.4,0.2
Incline Cable Chest;press-cable-incline
Cable Chest Press&Standing;press-cable
Cable Chest Press;press-machine
Flat Bench Cable;fly;cables:-0.4,0.2
Incline&Flye;fly-incline
Hammer Grip Incline|Palms Facing In;bench-incline;dbn
Incline&Bench Press|Incline Dumbbell Press;bench-incline
Push-Up Depth Jump|Drop Push;depth-push
Push Up to Side;pushup-side
Incline Push-Up Close;pushup-incline-close
Body Tricep;tri-body
Incline Push-Up;pushup-incline
Decline Push-Up|Feet Elevated;pushup-decline
Feet On An;pushup-ball
Suspended Push;pushup-straps
Clock Push|Plyo Push;pushup-plyo
Plyo Kettlebell;pushup-plyo;kb
Single-Arm Push-Up;pushup-one
Push-Up Wide|Pushups \\(;pushup-wide
Close-Grip Push-Up|Close Triceps;pushup-close
Pushups;pushup
Isometric Chest;squeeze
Wipers;wipers
Low Cable Crossover;crossover;cables:-0.3,0.1
Single-Arm Cable Cross;crossover-one
Cable Crossover;crossover;cables:-0.3,1.95
Cross Over;crossover;cables:-0.3,1.3
Iron Cross$&Cable;ironcross
Iron Cross$;crucifix;db
Crucifix;crucifix;db
Around The Worlds;pullover;db
One-Arm Flat Bench;fly-one;db1
Bodyweight Flyes;fly-floor
Dumbbell Flyes;fly
^Butterfly$;pecdeck
Neutral Grip;bench;dbn
One Arm Dumbbell Bench;bench-one;db1
Close-Grip Dumbbell Press;bench-close;dbn
Dumbbell Bench Press;bench
Chest Push&single|Chest Push&multiple;pass-kneel
Chest Push|Chest Pass;pass
Return Push;pass
Chain Press;floorpress;db
Ring Dips;dip;rings
Weighted Bench Dip;dip-bench;thighplate
Bench Dips;dip-bench
Dip Machine;dip-machine
Dips -|Bar Dip;dip;dipbars
Drag with Press;drag-press
Heavy Bag;bag
Svend;pass;plate
Bench Press - With Bands;bench;bb bandbar:0.03
Bench Press with Chains;bench;bb chains
Reverse Band Bench;bench;bb bandbar:2.0
Close-Grip EZ-Bar Press|JM Press|Reverse Triceps Bench;bench-close
Board Press|Powerlifting;bench
Lying Dumbbell Tricep|Tricep Extension -Pronated;skull
Band Skull;skull;band:-0.9,0.1
One Arm Pronated|One Arm Supinated;skull-one;db1
Tate;tate
Cable Lying Triceps;skull;cable:-1.0,0.2 stick
Cable Incline Triceps;skull-incline;cable:-1.0,0.2 stick
Incline Barbell Triceps;skull-incline
Skullcrusher|Lying Close-Grip Barbell|Lying Triceps;skull
Kneeling Cable Triceps;tri-kneel
Kickback&Dumbbell|Standing Bent-Over One;kick-one;db1
Standing Bent-Over Two;kick;db
Seated Bent-Over One&Triceps;kick-seat;db1
Seated Bent-Over Two;kick-seat;db
Machine Triceps;tri-machine
Pushdown&Triceps;pushdown;{HIGH} stick
Cable One Arm Tricep;pushdown-one;cable1:0.6,2.0,0.2
Rope Overhead|Extension with Rope;tri-over-split;cable:-0.9,1.9
Low Cable Triceps;tri-over;{BACKLOW} stick
Low-Pulley One-Arm Triceps;tri-over-one;cable1:-0.9,0.1,0.2
Band Overhead;tri-over;band:-0.25,0.03
Sled Overhead Triceps;tri-over-split;drag:-1.6
Chain Handle;tri-over-seat;db
Seated Triceps Press;tri-over-seat;dbc
Dumbbell One-Arm Triceps|Standing One-Arm Dumbbell Triceps;tri-over-one;db1
Standing Dumbbell Triceps;tri-over;dbc
Kettlebell Overhead Tri;tri-over;kbc
Towel;towel
Body-Up;body-up
Overhead Barbell Triceps;tri-over
Back Flyes;rear-stand;pull
Pull Apart;pullapart
External Rotation with Band;rotate-out;cable1:0.1,0.95,-1.2
Internal Rotation with Band;rotate-in;cable1:0.1,0.95,1.2
Cable Internal;rotate-in;cable1:0.1,0.95,1.2
External Rotation with Cable;rotate-out;cable1:0.1,0.95,-1.2
^External Rotation$;rotate-lying
Lateral Raise - With Bands;lateral;band
Shoulder Press - With Bands;press;band
Upright Row - With;upright;band
Anti-Gravity;front-prone
Straight Raises on Incline;front-prone
Barbell Incline Shoulder|Dumbbell Incline Shoulder;press-incline-raise
Rear Delt Row&Barbell;row
Behind the Neck|Behind Neck|Bradford;press
Barbell Shoulder Press|Seated Barbell Military;press-seat
Car Drivers;drivers
Clean and Jerk&One-Arm;clean-press;kb1
Clean and Jerk|Clean and Press;clean-press
Jerk Balance|Split Jerk$&Barbell|^Split Jerk;jerk
Jerk Dip;jerk-dip
Squat Jerk;jerk-squat
Power Jerk|Rack Delivery;press-push
Double Kettlebell Jerk|Double Kettlebell Push|Two-Arm Kettlebell Jerk;jerk-two;kb
Split Jerk;jerk-one-split
One-Arm Kettlebell Jerk|One-Arm Kettlebell Push;jerk-one
Linear Jammer&Landmine;jammer
Jammer;jammer-one
Push Press;press-push
Raise Over Head|Raise Above Head;front-high
Upright&Smith&One-Arm;upright-one;side1
Upright&Smith;upright;bb rails
Upright&One-Arm;upright-one;db1
Upright&Cable;upright;cable:0.5,0.08 stick
Upright;upright
Handstand;handstand
Kneeling Arm Drill;pass-kneel;none
Alternating Cable Shoulder;press-alt;cables:0,0.1
Seated Cable Shoulder;press-seat;cables:0,0.1
Cable Shoulder Press;press;cables:0,0.1
Bent Over Low-Pulley;rear;cable1:0.5,0.1,-1.1
Cable Rear Delt Fly;rear-stand;cables:0.9,1.6
Rope Rear-Delt|Low Pulley Row To Neck;facepull-seat;cable:1.4,1.0
Cable Seated Lateral;lateral-seat;cables:0,0.1
Face Pull;facepull;cable:1.2,1.8
Front Cable;front-one;cable1:-0.8,0.1,0.2
Low-Pulley Deltoid;lateral-one;cable1:0,0.1,-1.0
Arnold&Kettlebell;press-one;kb1
Arnold;press-arnold
Head On Bench;rear-head
Cuban;cuban
Lying One-Arm Rear|Lying Rear Lateral|Lying Rear Delt;rear-prone
Lying One-Arm Lateral;lateral-lying;db1
One-Arm Incline Lateral;lateral-incline
Seated Bent-Over Rear;rear-seat
Seated Side Lateral;lateral-seat
Seated Dumbbell Press|^Dumbbell Shoulder Press;press-seat
Reverse Flyes&Dumbbell;rear;db
Reverse Machine;rear-machine
Sled Reverse;rear-stand;drag:1.6
Dumbbell One-Arm Shoulder|Palm-In One-Arm;press-one;db1
See-Saw|Standing Alternating Dumbbell|Alternating Kettlebell Press|Seesaw;press-alt
Palms-In Dumbbell Press;press;dbn
Standing Dumbbell Press|Two-Arm Kettlebell Military;press
Front Incline;front-incline
Alternating Deltoid|Front Dumbbell Raise;front-alt
Single Dumbbell Raise;front;dbc
Front Two;front
Front Plate;front;plate
Scaption;scaption
Side Laterals to Front;lateral-front
One-Arm Side Lat;lateral-one;db1
Side Lateral|Power Partials;lateral
Dumbbell Raise;upright;db
Halo;halo;kbc
Pirate;ships;kbc
Kettlebell Seated Press;press-seat;kb
Thruster;thruster
Get-Up&Squat;getup-squat
Get-Up;getup
Double Kettlebell Snatch;snatch-stand;kb
Split Snatch&Kettlebell;snatch-one-split
Kettlebell Snatch;snatch-one
Military Press To The Side|Para Press;press-side;kb1
Circus;press-one;db1
Leverage Shoulder|Machine Shoulder;press-seat;lever:-0.75,1.6
Smith Machine Overhead;press-seat;bb rails
Backward Medicine;throw-back;mball
Scoop;throw-scoop;mball
Two-Arm Overhead Throw|Catch and Overhead;throw-over;mball
Battling;ropes
Log Lift;log
Overhead Backward;pull-back;drag:1.7
Backward Drag;pull-back;drag:1.7
Military Press;press
Hip Extension with Bands;leg-kick;ankle:0.6,0.1
Hip Flexion with Band;leg-flex;ankle:-0.9,0.1
Cable Kickback;leg-kick;ankle:0.75,0.1
Hip Lift with Band;bridge;bandlegs
Monster;monster
Barbell Glute Bridge;bridge;bbhip
Hip Thrust;thrust
Kneeling Jump;jump-kneel
Kneeling Squat;squat-kneel
Single Leg Glute;bridge-one
Physioball;bridge-ball
Bridge\\);bridge
Flutter;flutter
^Leg Lift;leg-swing-back
Kickback;kickback-floor
Step-up with Knee;stepup-knee
Downward Facing;hyper-ball
Pull Through&Band;pullthrough;cable:-0.9,0.1
Pull Through;pullthrough;{BACKLOW}
Good Morning&Seated|Seated Good;goodmorning-seat
Good Morning&Band;goodmorning;none
Good Morning;goodmorning
One-Legged Deadlift;rdl-one;kb1
Romanian Deadlift from;rdl;bb
Smith&Stiff;rdl;bb rails
Romanian|Stiff|Wide Stance Stiff;rdl
Sumo High Pull;pull-high;kbc
Reverse Band Sumo;sumo;bb bandbar:2.0
Sumo Deadlift with Bands;sumo;bb bandbar:0.03
Sumo Deadlift with Chains;sumo;bb chains
Sumo;sumo
Reverse Band Deadlift;deadlift;bb bandbar:2.0
Deadlift with Bands;deadlift;bb bandbar:0.03
Deadlift with Chains;deadlift;bb chains
Rack Pull with;deadlift-high;bb bandbar:0.03
Rack Pull;deadlift-high
Deficit Deadlift;deadlift-raised
Side Deadlift;deadlift-side;side1
Leverage Deadlift|Trap Bar|Rickshaw|Car Deadlift;cardead
Cable Deadlift;deadlift;cable:0.3,0.05 stick
Axle;deadlift;bb
Muscle Snatch|Power Snatch|Hang Snatch;snatch-stand
Snatch Deadlift|Clean Deadlift|Barbell Deadlift;deadlift
Snatch Pull|Snatch Shrug|Clean Pull|Clean Shrug;pull-shrug
Snatch Balance;snatch-balance
Split Snatch;snatch-split
Snatch;snatch
Split Clean;clean-split
Smith&Clean;clean-stand;bb
Dumbbell Clean;clean-stand;db
Two-Arm Kettlebell Clean|^Open Palm|Double Kettlebell Alternating Hang;clean-two
Clean&Kettlebell;clean-one;kb1
Power Clean|Hang Clean;clean-stand
Clean$|^Clean from;clean
Swings;swing-one
Vertical Swing;swing;dbc
Lunge Pass;lunge-pass
Split Squat Jumps|Split Jump|Scissors Jump;jump-split
Floor Glute-Ham|Natural Glute|Prone Manual;ghr;none
Glute Ham;ghr-machine
Knee Tuck Jump;jump-tuck
Linear 3-Part;start
Wall Drill;wall-drive
Moving Claw;skip
Reverse Hyper;rev-hyper
Box Skip;skip-box
Hurdle Hops|Hop Progression;jump-hurdle
Box Shuffle;jump-box-side
Seated Box Jump;jump-seat;db
Box Jump|Bench Jump;jump-box
Hamstring Slides;slides
No Hyperextension;hyper-floor
Ball Hyper;hyper-ball
Hyperextensions;hyper
Atlas Stone Trainer;stone;stone
Atlas|Keg|Sandbag;stone-box
Neck Exercise - Front;neck-front
Neck Exercise - Sides;neck-sides
Face Down Plate;neck-down
Face Up Plate;neck-up
Harness Neck;neck-harness
Squats - With Bands;squat-sides;band
Hack Squat&Barbell;deadlift-behind
Hack Squat|Chair Squat|Lying Machine;hack
Side Split;split-side
Smith Single-Leg;split-raised-back;rails
Split Squat with Dumb;split-raised;db
Suspended Split;split-raised;none
Lunge Sprint;lunge-back;rails
Lunge&Barbell;lunge-back
Lunge&Dumbbell;lunge;db
Walking Lunge;lunge
Step Ups&Barbell;stepup-back
Step Ups;stepup;db
Overhead Kettlebell Squats;squat-one-overhead;kb1
Overhead Squat;squat-overhead
Weighted Jump;jump-back
Sissy;sissy;none
Zercher;squat-zercher
Jefferson;jefferson
Frankenstein|Front Squat \\(|Front Barbell Squat$;squat-front
Front Barbell Squat To;squat-front;box:-0.36,0.36
Box Squat&Reverse Band;squat;box:-0.36,0.36 bandbar:2.0
Box Squat&Band;squat;box:-0.36,0.36 bandbar:0.03
Box Squat&Chain;squat;box:-0.36,0.36 chains
High Box;pistol;box:-0.4,0.34
Box Squat|Squat To A Bench&Barbell;squat;box:-0.36,0.36
Squat To A Bench;squat-sides;db box:-0.36,0.36
One Leg Barbell;split-raised-back
Reverse Band Power;squat;bandbar:2.0
Squat with Bands;squat;bandbar:0.03
Squat with Chains;squat;chains
Wide Stance Barbell;squat-wide
Plie;plie;dbc
Weighted Squat;plie;plate
Pistol&Smith;pistol;none
Pistol;pistol;kbc
Goblet;squat-hold;kbc
Two Kettlebells;squat-hold;kb
Smith Machine Squat;squat;rails
Freehand Jump|Rocket Jump|Quick Leap;jump
Squat&Barbell;squat
Dumbbell Squat;squat-sides
Bodyweight Squat;squat-body
Diagonal Bound|Stride Jump;bound
Double Leg Butt;jump-heels
Single Leg Butt;jump-heel-one
Frog Hops;jump
Mountain;climber
Long Jump;jump-long
Star Jump;jump-star
Leg Ext&Single;legext-one
Leg Extensions;legext
Leg Press;legpress
Crawl Sled;crawl-sled
Conan;carry-front;log
Depth Jump;depth
Leg Push-off;jump-one-box
Sled Drag;drag-forward;drag:-1.8,1
Sled Row;sled-row;drag:1.7
Tire;tire
Yoke;carry-back;yoke
Shrug&Behind&Smith;shrug-behind;bb rails
Shrug&Behind;shrug-behind
Middle Back Shrug;shrug-prone
Leverage Shrug;shrug;frame
Cable Shrug;shrug;cable:0.5,0.08 stick
Shrug;shrug
Scapular;scap
One-Arm Long;row-landmine-one
Long Bar|T-Bar Row with;row-landmine
Lying T-Bar;row-prone;bb:0.12
Incline Bench Pull;row-prone
Incline Row;row-prone
Cambered|Bench Mid;row-flat
Smith&Row;row;bb rails
Reverse Grip Bent|Bent Over Barbell;row
Palms In;row;dbn
Two-Dumbbell;row
One-Arm Dumbbell Row;row-bench
Renegade;renegade
Alternating Kettlebell Row;row-alt
One-Arm Kettlebell Row;row-one;kb1
Two-Arm Kettlebell Row;row
Cable Incline Push;pushdown-incline
Straight-Arm Pulldown;pulldown-straight;{HIGH} stick
Close-Grip Front|V-Bar Pulldown|Underhand;pulldown-close
One Arm Lat;pulldown-one
Pulldown$|Lat Pulldown|Pulldown Behind;pulldown;latbar
Kneeling High;row-kneel;cable:0.8,1.9
Kneeling Single;row-kneel-one;cable1:0.8,1.9,0.2
Shotgun;row-stand;cable1:1.4,1.0,0.2
Elevated Cable|Cable Row|Pulley Row;row-seat;cable:1.2,0.75 stick
High Row;row-machine-high
Iso Row;row-machine
Assisted Pull;pullup;band
Kipping|^Muscle Up;muscleup;pullbar
Straps|Suspended Row;inverted;straps
Mid Row|Inverted Row;inverted;lowbar
Sternum;pullup-lean
London;bridge-climb
One Arm Chin;pullup-one
Rope Climb;rope
Side To Side;pullup-side
Chin-Up|V-Bar|Mixed Grip;pullup-close
Rear Pull|Pull-Up|Pullups|Pull Ups|Pulldowns;pullup
Lower Back Curl;curl-up
Seated Overhead;overhead-seat
Overhead Stretch|Upward;overhead
Scissor Kick;scissor
Standing Lateral|Tricep Side;lateral-lean
Vacuum;vacuum
Toe Touchers;toe-touch-lying
Torso Rotation&Exercise ball;ball-turn
Adductor/|Groin and Back;butterfly
Adductor&Foam;roll-quad
Groiners;groiner
Side Leg;legs-side
Side Lying Groin;legs-side-strap
Bent Leg Groin;frog-lying
Seated Biceps;arms-back-sit
Brachialis|Triceps-SMR;roll-arm
Standing Biceps;arms-back
Ankle Circles;ankle
Elbows Against;calf-elbow
Hands Against;calf-wall
Knee Circles;knee-circle
Seated Calf Stretch;foot-strap
Soleus;soleus
Calves-SMR;roll-calf
Peroneals-SMR;roll-side
Anterior Tib;roll-shin
Foot-SMR;roll-foot
Peroneals|Posterior Tib;foot-strap
Gastroc;step-calf
Dynamic Chest;swing-arms
Elbows Back|Elbow Circles;elbows
Stability Ball;chest-ball
Behind Head;chest-partner
Chest And Front;wand
Arm Circles;circles;none
Seated Front;front-delt
Shoulder Circles;circles-shoulder
Shoulder Raise;raise-arm
Shoulder Stretch$&Other;wand
Shoulder Stretch|Wrist Pull;cross-arm
Chair Upper;chair-back
Forearm Stretch;forearm-kneel
Wrist Circles;wrists
Ankle On|Lying Glute;figure4
Hip Circles \\(;hip-prone
Knee Across|Lying Crossover;cross-lying
One Knee;hug-one
Seated Glute;hug-seat
Hip Circles;hip-stand
Iliotibial;roll-side
Piriformis;roll-glute
IT Band;itb
90/90;ham-9090
Front Leg Raises;leg-swing;none
Inchworm;inchworm
Leg-Up|^Lying Hamstring;ham-strap
Runner's;runner
Seated Hamstring and;foot-strap
Seated Floor|Seated Hamstring;long-sit
Toe Touches|Upper Back-Leg;toe-touch
Straddle|Intermediate Groin;straddle
Greatest;greatest
Hamstring-SMR;roll-ham
Chair Leg;chair-ham
Standing Hamstring;ham-stand-strap
Hamstring Stretch;ham-stand
Cat Str;cat
Child;child
Hug Knees;hug-both
Pelvic Tilt Into;pelvis-tilt
Reverse Lunge;lunge-turn
Seated Spinal;turn-seat
Standing Pelvic;pelvis-stand
Superman;superman
Hug A Ball;ball-hug
Pyramid;pyramid
Lower Back-SMR|Rhomboids;roll-back
Neck-SMR;roll-neck
Chin To Chest;neck-chin
Side Neck;neck-tilt
All Fours;quad-fours
Iron Crosses;cross-prone
Kneeling Hip|Intermediate Hip;hipflex-kneel
Ceiling;look-up
Lying Prone Quad;quad-prone
On Your Side;quad-side
Locust;locust
Rear Leg;leg-swing-back
Sit Squats;sit-squat
Standing Hip Flex;hipflex-stand
Quadriceps-SMR;roll-quad
On-Your-Back;quad-bed
Standing Elevated;quad-raised
Quad Stretch;quad-stand
Overhead Tri|Triceps Stretch;tri-stretch
Dynamic Back;back-dynamic
Middle Back|Upper Back Stretch;back-round
Against Wall;wall-arm
Side-Lying;side-lying-reach
Latissimus;roll-lat
Chair Lower;chair-fold
One Handed;hang-one
Overhead Lat;lat-lean
Spinal;spine
"""


def parse():
    for line in RULES.strip().splitlines():
        pattern, pose, *gear = (x.strip() for x in line.split(';'))
        yield pattern, [[re.compile(p) for p in option.split('&')] for option in pattern.split('|')], pose, (gear or ['='])[0]


def choose(rows):
    """[(pose, equipment)] for each exercise, plus how often each rule was used."""
    rules, used, picks = list(parse()), {}, []
    for name, equipment, kind, primary, _ in rows:
        for pattern, options, pose, gear in rules:
            # '|' separates options. What follows '&' may match the name, the equipment or the kind.
            if any(main.search(name) and all(
                    any(p.search(x) for x in (name, equipment, kind)) for p in also) for main, *also in options):
                break
        else:
            raise SystemExit(f'No pose for {name} ({equipment})')
        used[pattern] = used.get(pattern, 0) + 1
        picks.append((pose, {'=': DEFAULT.get(equipment, ''), 'none': ''}.get(gear, gear)))
    return picks, [p for p, *_ in rules if p not in used]


ROWS = json.loads((Path(__file__).resolve().parents[2] / 'src/data/exercises.json').read_text())
if __name__ == '__main__':
    from poses import POSES
    picks, unused = choose(ROWS)
    needs = lambda pose: '@' in str(POSES[pose][2])
    print(len(picks), 'exercises,', len({(p, g if needs(p) else '') for p, g in picks}), 'pictures; unused rules:', unused)
    print('missing poses:', {p for p, _ in picks if p not in POSES})
