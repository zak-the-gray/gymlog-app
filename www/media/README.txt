Exercise artwork lives here.

Drop your thumbnail and animation files straight into this folder, then put the
FILE NAME in the `thumb` and `gif` columns of data/exercises.csv. Example:

    name,group,equipment,tracking,target,assisting,thumb,gif,aliases
    Barbell Flat Bench Press,Chest,Barbell,weight_reps,chest,"front_delts,triceps",bench.jpg,bench.gif,

Re-run install.php and the app picks them up.

Anything uploaded through the app's "Edit exercise" screen is also saved here,
named u<user>-e<exercise>-thumb.<ext> or u<user>-e<exercise>-gif.gif.

Nothing in this folder is reachable from the web directly — .htaccess denies it
and media.php serves files only to a signed-in account.
