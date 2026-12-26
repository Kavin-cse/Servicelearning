# Keep kotlinx.serialization descriptors and generated serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.unistay.desk.data.model.**$$serializer { *; }
-keepclassmembers class com.unistay.desk.data.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.unistay.desk.data.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
